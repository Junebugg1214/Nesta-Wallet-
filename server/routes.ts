import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { insertMedicalRecordSchema, insertRecordShareSchema, insertChatMessageSchema } from "@shared/schema";
import { analyzeHealthRecord, chatWithAI, analyzeForProvider } from "./openai";
import multer from "multer";
import path from "path";
import fs from "fs";
import { nanoid } from "nanoid";

// File upload configuration
const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  dest: uploadDir,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF, JPG, PNG files are allowed.'));
    }
  },
});

function generateAccessCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Medical Records routes
  app.get('/api/records', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const records = await storage.getMedicalRecords(userId);
      res.json(records);
    } catch (error) {
      console.error("Error fetching records:", error);
      res.status(500).json({ message: "Failed to fetch records" });
    }
  });

  app.post('/api/records/upload', isAuthenticated, upload.single('file'), async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const file = req.file;
      
      if (!file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const { title, category, provider, recordDate } = req.body;
      
      if (!title || !category) {
        return res.status(400).json({ message: "Title and category are required" });
      }

      // Create unique filename
      const fileExtension = path.extname(file.originalname);
      const uniqueFileName = `${nanoid()}_${file.originalname}`;
      const newFilePath = path.join(uploadDir, uniqueFileName);
      
      // Move file to final location
      fs.renameSync(file.path, newFilePath);

      // Create record
      const recordData = {
        userId,
        title,
        category,
        fileName: file.originalname,
        filePath: newFilePath,
        fileSize: file.size,
        mimeType: file.mimetype,
        provider: provider || null,
        recordDate: recordDate ? new Date(recordDate) : null,
        status: 'processing' as const,
      };

      const record = await storage.createMedicalRecord(recordData);

      // Log audit
      await storage.createAuditLog({
        userId,
        action: 'upload',
        resourceType: 'record',
        resourceId: record.id.toString(),
        details: { fileName: file.originalname, category },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      // Analyze with AI in background
      try {
        const aiSummary = await analyzeHealthRecord(newFilePath, file.mimetype);
        await storage.updateMedicalRecord(record.id, { 
          aiSummary, 
          status: 'verified' 
        });
      } catch (aiError) {
        console.error("AI analysis failed:", aiError);
        await storage.updateMedicalRecord(record.id, { 
          status: 'error' 
        });
      }

      res.json(record);
    } catch (error) {
      console.error("Error uploading record:", error);
      res.status(500).json({ message: "Failed to upload record" });
    }
  });

  app.get('/api/records/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const recordId = parseInt(req.params.id);
      
      const record = await storage.getMedicalRecord(recordId, userId);
      if (!record) {
        return res.status(404).json({ message: "Record not found" });
      }

      res.json(record);
    } catch (error) {
      console.error("Error fetching record:", error);
      res.status(500).json({ message: "Failed to fetch record" });
    }
  });

  app.delete('/api/records/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const recordId = parseInt(req.params.id);
      
      const record = await storage.getMedicalRecord(recordId, userId);
      if (!record) {
        return res.status(404).json({ message: "Record not found" });
      }

      // Delete file
      if (fs.existsSync(record.filePath)) {
        fs.unlinkSync(record.filePath);
      }

      await storage.deleteMedicalRecord(recordId, userId);

      // Log audit
      await storage.createAuditLog({
        userId,
        action: 'delete',
        resourceType: 'record',
        resourceId: recordId.toString(),
        details: { fileName: record.fileName },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ message: "Record deleted successfully" });
    } catch (error) {
      console.error("Error deleting record:", error);
      res.status(500).json({ message: "Failed to delete record" });
    }
  });

  // Record Sharing routes
  app.post('/api/shares', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { recordId, providerName, providerFacility, expirationHours = 24 } = req.body;
      
      if (!recordId || !providerName) {
        return res.status(400).json({ message: "Record ID and provider name are required" });
      }

      // Verify record ownership
      const record = await storage.getMedicalRecord(recordId, userId);
      if (!record) {
        return res.status(404).json({ message: "Record not found" });
      }

      const accessCode = generateAccessCode();
      const expiresAt = new Date(Date.now() + (expirationHours * 60 * 60 * 1000));

      const share = await storage.createRecordShare({
        recordId,
        userId,
        accessCode,
        providerName,
        providerFacility,
        expiresAt,
      });

      // Log audit
      await storage.createAuditLog({
        userId,
        action: 'share',
        resourceType: 'record',
        resourceId: recordId.toString(),
        details: { providerName, accessCode, expiresAt },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json(share);
    } catch (error) {
      console.error("Error creating share:", error);
      res.status(500).json({ message: "Failed to create share" });
    }
  });

  app.get('/api/shares', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const shares = await storage.getActiveShares(userId);
      res.json(shares);
    } catch (error) {
      console.error("Error fetching shares:", error);
      res.status(500).json({ message: "Failed to fetch shares" });
    }
  });

  app.post('/api/shares/:id/revoke', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const shareId = parseInt(req.params.id);
      
      await storage.revokeShare(shareId, userId);

      // Log audit
      await storage.createAuditLog({
        userId,
        action: 'revoke',
        resourceType: 'share',
        resourceId: shareId.toString(),
        details: {},
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ message: "Share revoked successfully" });
    } catch (error) {
      console.error("Error revoking share:", error);
      res.status(500).json({ message: "Failed to revoke share" });
    }
  });

  // Provider Portal routes
  app.post('/api/provider/access', async (req: any, res) => {
    try {
      const { accessCode, licenseNumber, facility } = req.body;
      
      if (!accessCode || !licenseNumber) {
        return res.status(400).json({ message: "Access code and license number are required" });
      }

      const share = await storage.getShareByAccessCode(accessCode);
      if (!share) {
        return res.status(404).json({ message: "Invalid or expired access code" });
      }

      // Mark as accessed
      await storage.markShareAccessed(share.id);

      // Get the record
      const record = await storage.getMedicalRecord(share.recordId, share.userId);
      if (!record) {
        return res.status(404).json({ message: "Record not found" });
      }

      // Get all patient records for comprehensive analysis
      const allPatientRecords = await storage.getMedicalRecords(share.userId);

      // Log audit
      await storage.createAuditLog({
        userId: share.userId,
        action: 'access',
        resourceType: 'record',
        resourceId: record.id.toString(),
        details: { accessCode, licenseNumber, facility, providerAccess: true },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ record, share, allPatientRecords });
    } catch (error) {
      console.error("Error accessing record:", error);
      res.status(500).json({ message: "Failed to access record" });
    }
  });

  // Provider AI Analysis routes
  app.post('/api/provider/analyze', async (req: any, res) => {
    try {
      const { accessCode, analysisType, query } = req.body;
      
      if (!accessCode) {
        return res.status(400).json({ message: "Access code is required" });
      }

      const share = await storage.getShareByAccessCode(accessCode);
      if (!share) {
        return res.status(404).json({ message: "Invalid or expired access code" });
      }

      // Get all patient records for analysis
      const allPatientRecords = await storage.getMedicalRecords(share.userId);
      
      let analysisResult;
      
      if (query) {
        // Custom query analysis
        analysisResult = await chatWithAI(query, allPatientRecords);
      } else if (analysisType) {
        // Predefined analysis types
        analysisResult = await analyzeForProvider(allPatientRecords, analysisType);
      } else {
        return res.status(400).json({ message: "Either query or analysisType is required" });
      }

      // Log audit
      await storage.createAuditLog({
        userId: share.userId,
        action: 'analyze',
        resourceType: 'records',
        resourceId: share.recordId.toString(),
        details: { accessCode, analysisType, query, providerAnalysis: true },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ analysis: analysisResult });
    } catch (error) {
      console.error("Error in provider analysis:", error);
      res.status(500).json({ message: "Failed to perform analysis" });
    }
  });

  // AI Assistant routes
  app.post('/api/chat', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { message } = req.body;
      
      if (!message) {
        return res.status(400).json({ message: "Message is required" });
      }

      // Save user message
      await storage.createChatMessage({
        userId,
        role: 'user',
        content: message,
      });

      // Get user's medical records for context
      const records = await storage.getMedicalRecords(userId);
      
      // Get AI response
      const aiResponse = await chatWithAI(message, records);

      // Save AI response
      await storage.createChatMessage({
        userId,
        role: 'assistant',
        content: aiResponse,
      });

      res.json({ response: aiResponse });
    } catch (error) {
      console.error("Error in chat:", error);
      res.status(500).json({ message: "Failed to process chat message" });
    }
  });

  app.get('/api/chat/history', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const messages = await storage.getChatMessages(userId);
      res.json(messages.reverse()); // Most recent first
    } catch (error) {
      console.error("Error fetching chat history:", error);
      res.status(500).json({ message: "Failed to fetch chat history" });
    }
  });

  app.delete('/api/chat/history', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      await storage.clearChatHistory(userId);
      res.json({ message: "Chat history cleared" });
    } catch (error) {
      console.error("Error clearing chat history:", error);
      res.status(500).json({ message: "Failed to clear chat history" });
    }
  });

  // Stats routes
  app.get('/api/stats', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const stats = await storage.getUserStats(userId);
      res.json(stats);
    } catch (error) {
      console.error("Error fetching stats:", error);
      res.status(500).json({ message: "Failed to fetch stats" });
    }
  });

  // Audit routes
  app.get('/api/audit', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const logs = await storage.getAuditLogs(userId);
      res.json(logs);
    } catch (error) {
      console.error("Error fetching audit logs:", error);
      res.status(500).json({ message: "Failed to fetch audit logs" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
