import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { insertMedicalRecordSchema, insertRecordShareSchema, insertChatMessageSchema } from "@shared/schema";
import { analyzeHealthRecord, chatWithAI, analyzeForProvider, generateScreeningReminders } from "./openai";
import { generateDigitalTwinFromMedicalRecords, updateDigitalTwinWithNewRecord, generateHealthPredictions } from "./digital-twin-ai";
import { ehrService } from "./ehr-integration";
import { wearableService } from "./wearable-integration";
import { medicalResearchAI } from "./medical-research-ai";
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
      console.log('Provider access attempt:', { accessCode, share });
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

  // Demo routes
  app.post('/api/demo/setup', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Check if user already has demo data
      const existingRecords = await storage.getMedicalRecords(userId);
      if (existingRecords.length > 0) {
        return res.json({ message: "Demo data already exists" });
      }

      // Create sample medical records
      const sampleRecords = [
        {
          userId,
          title: "Complete Blood Count (CBC) - Annual Checkup",
          category: "lab-results",
          fileName: "cbc_results_2024.pdf",
          filePath: "/demo/cbc_results.pdf",
          fileSize: 245760,
          mimeType: "application/pdf",
          provider: "City General Hospital",
          recordDate: new Date("2024-01-15"),
          status: "verified" as const,
          aiSummary: "Complete Blood Count results show normal values across all parameters. White blood cell count: 6,800/μL (normal range 4,000-10,000). Red blood cell count: 4.5 million/μL (normal). Hemoglobin: 14.2 g/dL (normal). Hematocrit: 42% (normal). Platelet count: 285,000/μL (normal). No abnormalities detected. Recommend continuing current health maintenance routine."
        },
        {
          userId,
          title: "Prescription - Lisinopril for Hypertension",
          category: "prescriptions",
          fileName: "lisinopril_prescription.pdf",
          filePath: "/demo/lisinopril_rx.pdf",
          fileSize: 128640,
          mimeType: "application/pdf",
          provider: "Dr. Sarah Johnson, MD",
          recordDate: new Date("2024-02-10"),
          status: "verified" as const,
          aiSummary: "Prescription for Lisinopril 10mg tablets. Instructions: Take one tablet by mouth daily for blood pressure control. 30-day supply with 2 refills remaining. Prescribed for essential hypertension management. Monitor blood pressure regularly and report any side effects such as persistent dry cough, dizziness, or swelling."
        },
        {
          userId,
          title: "Chest X-Ray - Routine Screening",
          category: "imaging",
          fileName: "chest_xray_2024.jpg",
          filePath: "/demo/chest_xray.jpg",
          fileSize: 512000,
          mimeType: "image/jpeg",
          provider: "City Radiology Center",
          recordDate: new Date("2024-03-05"),
          status: "verified" as const,
          aiSummary: "Chest X-ray PA and lateral views show clear lung fields bilaterally. No evidence of pneumonia, pleural effusion, or pneumothorax. Heart size and mediastinal contours appear normal. No acute cardiopulmonary abnormalities identified. Recommendation: Continue routine annual screening."
        },
        {
          userId,
          title: "Lipid Panel - Cholesterol Check",
          category: "lab-results",
          fileName: "lipid_panel_results.pdf",
          filePath: "/demo/lipid_panel.pdf",
          fileSize: 198400,
          mimeType: "application/pdf",
          provider: "HealthFirst Labs",
          recordDate: new Date("2024-03-20"),
          status: "verified" as const,
          aiSummary: "Lipid panel results: Total cholesterol 195 mg/dL (desirable <200), LDL cholesterol 118 mg/dL (near optimal <130), HDL cholesterol 58 mg/dL (good >40 for men, >50 for women), Triglycerides 142 mg/dL (normal <150). Overall lipid profile shows good cardiovascular risk management. Continue current diet and exercise regimen."
        },
        {
          userId,
          title: "Annual Physical Examination Summary",
          category: "consultation-notes",
          fileName: "annual_physical_2024.pdf",
          filePath: "/demo/annual_physical.pdf",
          fileSize: 331776,
          mimeType: "application/pdf",
          provider: "Dr. Michael Chen, MD",
          recordDate: new Date("2024-04-15"),
          status: "verified" as const,
          aiSummary: "Annual physical examination findings: Blood pressure 128/82 mmHg (slightly elevated), Heart rate 72 bpm (normal), Weight 165 lbs, BMI 24.1 (normal). Physical examination unremarkable. Current medications: Lisinopril 10mg daily for hypertension. Recommendations: Continue blood pressure monitoring, maintain healthy diet and regular exercise, follow up in 6 months for BP check."
        }
      ];

      // Insert sample records
      for (const record of sampleRecords) {
        await storage.createMedicalRecord(record);
      }

      // Get the first created record for sharing
      const userRecords = await storage.getMedicalRecords(userId);
      const firstRecord = userRecords[0];

      // Create sample record share for demo
      if (firstRecord) {
        await storage.createRecordShare({
          recordId: firstRecord.id,
          userId,
          accessCode: "DEMO01",
          providerName: "Demo Healthcare Provider",
          providerFacility: "Demo Medical Center", 
          expiresAt: new Date(Date.now() + (7 * 24 * 60 * 60 * 1000)), // 7 days
        });
      }

      // Create sample chat messages
      const sampleChatMessages = [
        {
          userId,
          role: "user" as const,
          content: "What medications am I currently taking?"
        },
        {
          userId,
          role: "assistant" as const,
          content: "Based on your medical records, you are currently taking:\n\n• **Lisinopril 10mg** - Take one tablet daily by mouth for blood pressure control\n  - Prescribed by Dr. Sarah Johnson, MD on February 10, 2024\n  - Used for essential hypertension management\n  - 30-day supply with 2 refills remaining\n\n**Important reminders:**\n- Monitor your blood pressure regularly\n- Report any side effects like persistent dry cough, dizziness, or swelling\n- This information is for educational purposes only - always consult your healthcare provider for medical decisions."
        }
      ];

      for (const message of sampleChatMessages) {
        await storage.createChatMessage(message);
      }

      // Mark user as demo user
      await storage.upsertUser({
        id: userId,
        isDemoUser: true
      });

      // Log demo setup
      await storage.createAuditLog({
        userId,
        action: 'demo_setup',
        resourceType: 'system',
        resourceId: 'demo',
        details: { recordsCreated: sampleRecords.length },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ 
        message: "Demo data created successfully", 
        recordsCreated: sampleRecords.length 
      });
    } catch (error) {
      console.error("Error setting up demo:", error);
      res.status(500).json({ message: "Failed to setup demo data" });
    }
  });

  app.delete('/api/demo/cleanup', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Get all user records to delete demo ones
      const records = await storage.getMedicalRecords(userId);
      const demoRecords = records.filter(record => record.filePath.startsWith('/demo/'));
      
      // Delete demo records
      for (const record of demoRecords) {
        await storage.deleteMedicalRecord(record.id, userId);
      }

      // Clear chat history
      await storage.clearChatHistory(userId);

      // Update user to not be demo user
      await storage.upsertUser({
        id: userId,
        isDemoUser: false
      });

      // Log demo cleanup
      await storage.createAuditLog({
        userId,
        action: 'demo_cleanup',
        resourceType: 'system',
        resourceId: 'demo',
        details: { recordsDeleted: demoRecords.length },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ 
        message: "Demo data cleaned up successfully", 
        recordsDeleted: demoRecords.length 
      });
    } catch (error) {
      console.error("Error cleaning up demo:", error);
      res.status(500).json({ message: "Failed to cleanup demo data" });
    }
  });

  // Screening reminders endpoint
  app.get("/api/screening-reminders", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Calculate age from user data if available, otherwise default to 35
      let userAge = 35;
      if (user.firstName && user.lastName) {
        // Try to get age from records or use a default
        const records = await storage.getMedicalRecords(userId);
        // Look for age information in medical records
        const ageRecord = records.find(r => 
          r.aiAnalysis?.toLowerCase().includes('age') || 
          r.aiAnalysis?.toLowerCase().includes('year old') ||
          r.title.toLowerCase().includes('annual') ||
          r.title.toLowerCase().includes('physical')
        );
        
        if (ageRecord?.aiAnalysis) {
          const ageMatch = ageRecord.aiAnalysis.match(/(\d{2})\s*(?:year|yr|y\.o\.)\s*old/i);
          if (ageMatch) {
            userAge = parseInt(ageMatch[1]);
          }
        }
      }

      const medicalRecords = await storage.getMedicalRecords(userId);
      const reminders = await generateScreeningReminders(userAge, medicalRecords);

      await storage.createAuditLog({
        userId,
        action: "screening_reminders_generated",
        resourceType: "system",
        resourceId: "screening",
        details: `Generated screening reminders for age ${userAge}`,
        timestamp: new Date()
      });

      res.json(reminders);
    } catch (error) {
      console.error("Error generating screening reminders:", error);
      res.status(500).json({ message: "Failed to generate screening reminders" });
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

  // Pharmacy connection routes
  app.post('/api/pharmacies', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const pharmacyData = {
        ...req.body,
        userId,
      };

      const pharmacy = await storage.createPharmacyConnection(pharmacyData);
      
      await storage.createAuditLog({
        userId,
        action: 'pharmacy_connect',
        resourceType: 'pharmacy',
        resourceId: pharmacy.id.toString(),
        details: { pharmacyName: pharmacy.pharmacyName },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json(pharmacy);
    } catch (error) {
      console.error("Error connecting pharmacy:", error);
      res.status(500).json({ message: "Failed to connect pharmacy" });
    }
  });

  app.get('/api/pharmacies', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const pharmacies = await storage.getPharmacyConnections(userId);
      res.json(pharmacies);
    } catch (error) {
      console.error("Error fetching pharmacies:", error);
      res.status(500).json({ message: "Failed to fetch pharmacies" });
    }
  });

  app.delete('/api/pharmacies/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const pharmacyId = parseInt(req.params.id);
      
      await storage.deletePharmacyConnection(pharmacyId, userId);
      
      await storage.createAuditLog({
        userId,
        action: 'pharmacy_disconnect',
        resourceType: 'pharmacy',
        resourceId: pharmacyId.toString(),
        details: {},
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ message: "Pharmacy disconnected successfully" });
    } catch (error) {
      console.error("Error disconnecting pharmacy:", error);
      res.status(500).json({ message: "Failed to disconnect pharmacy" });
    }
  });

  // Medication routes
  app.post('/api/medications', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const medicationData = {
        ...req.body,
        userId,
      };

      const medication = await storage.createMedication(medicationData);
      
      await storage.createAuditLog({
        userId,
        action: 'medication_add',
        resourceType: 'medication',
        resourceId: medication.id.toString(),
        details: { medicationName: medication.medicationName },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json(medication);
    } catch (error) {
      console.error("Error adding medication:", error);
      res.status(500).json({ message: "Failed to add medication" });
    }
  });

  app.get('/api/medications', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const medications = await storage.getMedications(userId);
      res.json(medications);
    } catch (error) {
      console.error("Error fetching medications:", error);
      res.status(500).json({ message: "Failed to fetch medications" });
    }
  });

  app.get('/api/medications/:id/fills', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const medicationId = parseInt(req.params.id);
      const fills = await storage.getMedicationFills(userId, medicationId);
      res.json(fills);
    } catch (error) {
      console.error("Error fetching medication fills:", error);
      res.status(500).json({ message: "Failed to fetch medication fills" });
    }
  });

  // Medication fill routes
  app.post('/api/medication-fills', isAuthenticated, async (req: any, res) => {
    try {
      const fillData = req.body;
      const fill = await storage.createMedicationFill(fillData);
      
      const userId = req.user.claims.sub;
      await storage.createAuditLog({
        userId,
        action: 'medication_fill',
        resourceType: 'medication_fill',
        resourceId: fill.id.toString(),
        details: { rxNumber: fill.rxNumber, quantityFilled: fill.quantityFilled },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json(fill);
    } catch (error) {
      console.error("Error recording medication fill:", error);
      res.status(500).json({ message: "Failed to record medication fill" });
    }
  });

  app.get('/api/medication-fills', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const fills = await storage.getMedicationFills(userId);
      res.json(fills);
    } catch (error) {
      console.error("Error fetching medication fills:", error);
      res.status(500).json({ message: "Failed to fetch medication fills" });
    }
  });

  // Pharmacy sync route
  app.post('/api/pharmacies/:id/sync', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const pharmacyId = parseInt(req.params.id);
      
      const syncResult = await storage.syncPharmacyData(userId, pharmacyId);
      
      await storage.createAuditLog({
        userId,
        action: 'pharmacy_sync',
        resourceType: 'pharmacy',
        resourceId: pharmacyId.toString(),
        details: syncResult,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json(syncResult);
    } catch (error) {
      console.error("Error syncing pharmacy data:", error);
      res.status(500).json({ message: "Failed to sync pharmacy data" });
    }
  });

  // Hospital connection routes
  app.post('/api/hospitals', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const hospitalData = {
        ...req.body,
        userId,
      };

      const hospital = await storage.createHospitalConnection(hospitalData);
      
      await storage.createAuditLog({
        userId,
        action: 'hospital_connect',
        resourceType: 'hospital',
        resourceId: hospital.id.toString(),
        details: { hospitalName: hospital.hospitalName },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json(hospital);
    } catch (error) {
      console.error("Error connecting hospital:", error);
      res.status(500).json({ message: "Failed to connect hospital" });
    }
  });

  app.get('/api/hospitals', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const hospitals = await storage.getHospitalConnections(userId);
      res.json(hospitals);
    } catch (error) {
      console.error("Error fetching hospitals:", error);
      res.status(500).json({ message: "Failed to fetch hospitals" });
    }
  });

  app.delete('/api/hospitals/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const hospitalId = parseInt(req.params.id);
      
      await storage.deleteHospitalConnection(hospitalId, userId);
      
      await storage.createAuditLog({
        userId,
        action: 'hospital_disconnect',
        resourceType: 'hospital',
        resourceId: hospitalId.toString(),
        details: {},
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ message: "Hospital disconnected successfully" });
    } catch (error) {
      console.error("Error disconnecting hospital:", error);
      res.status(500).json({ message: "Failed to disconnect hospital" });
    }
  });

  // Discharge record routes
  app.get('/api/discharge-records', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const records = await storage.getDischargeRecords(userId);
      res.json(records);
    } catch (error) {
      console.error("Error fetching discharge records:", error);
      res.status(500).json({ message: "Failed to fetch discharge records" });
    }
  });

  app.get('/api/discharge-records/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const recordId = parseInt(req.params.id);
      const record = await storage.getDischargeRecord(recordId, userId);
      
      if (!record) {
        return res.status(404).json({ message: "Discharge record not found" });
      }
      
      res.json(record);
    } catch (error) {
      console.error("Error fetching discharge record:", error);
      res.status(500).json({ message: "Failed to fetch discharge record" });
    }
  });

  // Generate discharge request link
  app.post('/api/generate-discharge-link', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { hospitalId, patientMrn } = req.body;

      if (!hospitalId || !patientMrn) {
        return res.status(400).json({ message: "Hospital ID and Patient MRN are required" });
      }

      const dischargeLink = await storage.generateDischargeLink(userId, hospitalId, patientMrn);
      
      await storage.createAuditLog({
        userId,
        action: 'discharge_link_generated',
        resourceType: 'discharge_link',
        resourceId: hospitalId,
        details: { patientMrn, link: dischargeLink },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ 
        link: dischargeLink,
        message: "Discharge link generated successfully. Share this with your healthcare provider."
      });
    } catch (error) {
      console.error("Error generating discharge link:", error);
      res.status(500).json({ message: "Failed to generate discharge link" });
    }
  });

  // Public discharge record submission endpoint (used by hospitals)
  app.get('/discharge/:token', async (req, res) => {
    try {
      const { token } = req.params;
      const tokenRecord = await storage.getDischargeRequestToken(token);
      
      if (!tokenRecord) {
        return res.status(404).send(`
          <html>
            <head><title>Invalid Discharge Link</title></head>
            <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px;">
              <h1 style="color: #dc3545;">Invalid or Expired Link</h1>
              <p>This discharge link is either invalid or has expired. Please contact your healthcare provider for a new link.</p>
            </body>
          </html>
        `);
      }

      // Render discharge upload form
      res.send(`
        <html>
          <head>
            <title>Hospital Discharge Record Upload - NestaWallet</title>
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <style>
              body { font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; line-height: 1.6; }
              .header { background: #0066cc; color: white; padding: 20px; border-radius: 8px; margin-bottom: 30px; }
              .form-group { margin-bottom: 20px; }
              label { display: block; margin-bottom: 5px; font-weight: bold; }
              input, textarea, select { width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; font-size: 16px; }
              textarea { height: 100px; }
              .btn { background: #0066cc; color: white; padding: 12px 24px; border: none; border-radius: 4px; cursor: pointer; font-size: 16px; }
              .btn:hover { background: #0052a3; }
              .patient-info { background: #f8f9fa; padding: 15px; border-radius: 4px; margin-bottom: 20px; }
              .required { color: red; }
            </style>
          </head>
          <body>
            <div class="header">
              <h1>Hospital Discharge Record Upload</h1>
              <p>Secure, HIPAA-compliant discharge record submission to NestaWallet</p>
            </div>

            <div class="patient-info">
              <h3>Patient Information</h3>
              <p><strong>Hospital:</strong> ${tokenRecord.hospitalId}</p>
              <p><strong>Medical Record Number:</strong> ${tokenRecord.patientMrn}</p>
              <p><strong>Request Date:</strong> ${new Date(tokenRecord.requestedAt).toLocaleDateString()}</p>
            </div>

            <form id="dischargeForm" enctype="multipart/form-data">
              <input type="hidden" name="token" value="${token}">
              
              <div class="form-group">
                <label for="hospitalName">Hospital Name <span class="required">*</span></label>
                <input type="text" id="hospitalName" name="hospitalName" required>
              </div>

              <div class="form-group">
                <label for="admissionDate">Admission Date <span class="required">*</span></label>
                <input type="datetime-local" id="admissionDate" name="admissionDate" required>
              </div>

              <div class="form-group">
                <label for="dischargeDate">Discharge Date <span class="required">*</span></label>
                <input type="datetime-local" id="dischargeDate" name="dischargeDate" required>
              </div>

              <div class="form-group">
                <label for="attendingPhysician">Attending Physician</label>
                <input type="text" id="attendingPhysician" name="attendingPhysician">
              </div>

              <div class="form-group">
                <label for="primaryDiagnosis">Primary Diagnosis <span class="required">*</span></label>
                <textarea id="primaryDiagnosis" name="primaryDiagnosis" required></textarea>
              </div>

              <div class="form-group">
                <label for="dischargeInstructions">Discharge Instructions <span class="required">*</span></label>
                <textarea id="dischargeInstructions" name="dischargeInstructions" required></textarea>
              </div>

              <div class="form-group">
                <label for="followUpCare">Follow-up Care Instructions</label>
                <textarea id="followUpCare" name="followUpCare"></textarea>
              </div>

              <div class="form-group">
                <label for="medications">Discharge Medications</label>
                <textarea id="medications" name="medications" placeholder="List medications with dosages and instructions"></textarea>
              </div>

              <div class="form-group">
                <label for="dischargeDocument">Discharge Summary Document (PDF)</label>
                <input type="file" id="dischargeDocument" name="dischargeDocument" accept=".pdf">
              </div>

              <button type="submit" class="btn">Submit Discharge Record</button>
            </form>

            <script>
              document.getElementById('dischargeForm').onsubmit = async function(e) {
                e.preventDefault();
                const formData = new FormData(this);
                
                try {
                  const response = await fetch('/api/discharge-submit', {
                    method: 'POST',
                    body: formData
                  });
                  
                  if (response.ok) {
                    document.body.innerHTML = \`
                      <div style="text-align: center; padding: 50px;">
                        <h1 style="color: #28a745;">✓ Discharge Record Submitted Successfully</h1>
                        <p>The discharge record has been securely transmitted to the patient's NestaWallet account.</p>
                        <p>The patient will receive a notification and can access their records immediately.</p>
                      </div>
                    \`;
                  } else {
                    alert('Error submitting discharge record. Please try again.');
                  }
                } catch (error) {
                  alert('Error submitting discharge record. Please try again.');
                }
              };
            </script>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("Error serving discharge form:", error);
      res.status(500).send("Internal server error");
    }
  });

  // Hospital discharge record submission endpoint
  app.post('/api/discharge-submit', async (req, res) => {
    try {
      const { token } = req.body;
      const tokenRecord = await storage.getDischargeRequestToken(token);
      
      if (!tokenRecord) {
        return res.status(404).json({ message: "Invalid or expired token" });
      }

      // Mark token as used
      await storage.markTokenAsUsed(tokenRecord.id);

      // Process discharge record data
      const dischargeData = {
        userId: tokenRecord.userId,
        admissionDate: new Date(req.body.admissionDate),
        dischargeDate: new Date(req.body.dischargeDate),
        hospitalName: req.body.hospitalName,
        attendingPhysician: req.body.attendingPhysician,
        primaryDiagnosis: req.body.primaryDiagnosis,
        dischargeInstructions: req.body.dischargeInstructions,
        followUpCare: req.body.followUpCare,
        medications: req.body.medications ? [req.body.medications] : [],
        medicalRecordNumber: tokenRecord.patientMrn,
        processingStatus: 'completed',
        isProcessed: true,
        stayDuration: Math.round((new Date(req.body.dischargeDate) - new Date(req.body.admissionDate)) / (1000 * 60 * 60)),
      };

      const dischargeRecord = await storage.createDischargeRecord(dischargeData);

      // Create audit log
      await storage.createAuditLog({
        userId: tokenRecord.userId,
        action: 'discharge_record_received',
        resourceType: 'discharge_record',
        resourceId: dischargeRecord.id.toString(),
        details: { 
          hospitalName: req.body.hospitalName,
          submissionMethod: 'hospital_portal',
          tokenUsed: token
        },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.json({ 
        message: "Discharge record submitted successfully",
        recordId: dischargeRecord.id
      });
    } catch (error) {
      console.error("Error submitting discharge record:", error);
      res.status(500).json({ message: "Failed to submit discharge record" });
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

  // Digital Twin API routes
  app.get('/api/digital-twin', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Get or create digital twin
      let twin = await storage.getDigitalTwin(userId);
      
      if (!twin) {
        // Generate digital twin from existing records
        const records = await storage.getMedicalRecords(userId);
        const analysis = await generateDigitalTwinFromMedicalRecords(userId, records);
        
        // Create the twin
        twin = await storage.createDigitalTwin({
          userId,
          twinId: `twin_${userId}_${Date.now()}`,
          healthScore: analysis.healthScore,
          modelVersion: "1.0",
          lastSync: new Date(),
          isActive: true,
        });

        // Store metrics
        for (const metric of analysis.metrics) {
          await storage.createHealthMetric({
            twinId: twin.id,
            ...metric,
            recordedAt: new Date(),
          });
        }

        // Store predictions
        for (const prediction of analysis.predictions) {
          await storage.createHealthPrediction({
            twinId: twin.id,
            ...prediction,
            factors: JSON.stringify(prediction.factors),
            recommendations: JSON.stringify(prediction.recommendations),
          });
        }

        // Store insights
        for (const insight of analysis.insights) {
          await storage.createTwinInsight({
            twinId: twin.id,
            ...insight,
          });
        }
      }

      // Get all twin data
      const metrics = await storage.getHealthMetrics(twin.id);
      const predictions = await storage.getHealthPredictions(twin.id);
      const insights = await storage.getTwinInsights(twin.id);

      // Format response
      const response = {
        id: twin.twinId,
        lastSync: twin.lastSync,
        healthScore: twin.healthScore,
        metrics: metrics.map(m => ({
          id: m.metricType,
          name: m.name,
          value: m.value,
          unit: m.unit,
          range: { min: m.rangeMin, max: m.rangeMax },
          trend: m.trend,
          lastUpdated: m.recordedAt?.toISOString() || new Date().toISOString(),
        })),
        predictions: predictions.map(p => ({
          condition: p.condition,
          riskLevel: p.riskLevel,
          probability: p.probability,
          timeframe: p.timeframe,
          factors: Array.isArray(p.factors) ? p.factors : JSON.parse(p.factors as string || '[]'),
          recommendations: Array.isArray(p.recommendations) ? p.recommendations : JSON.parse(p.recommendations as string || '[]'),
        })),
        insights: insights.filter(i => i.type === 'insight').map(i => i.content),
        recommendations: insights.filter(i => i.type === 'recommendation').map(i => i.content),
      };

      res.json(response);
    } catch (error) {
      console.error("Error fetching digital twin:", error);
      res.status(500).json({ message: "Failed to fetch digital twin" });
    }
  });

  app.post('/api/digital-twin/sync', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Get latest medical records
      const records = await storage.getMedicalRecords(userId);
      
      // Regenerate twin analysis
      const analysis = await generateDigitalTwinFromMedicalRecords(userId, records);
      
      // Update or create twin
      let twin = await storage.getDigitalTwin(userId);
      
      if (twin) {
        // Update existing twin
        twin = await storage.updateDigitalTwin(twin.id, {
          healthScore: analysis.healthScore,
          lastSync: new Date(),
        });

        // Clear old data and add new
        const oldInsights = await storage.getTwinInsights(twin.id);
        for (const insight of oldInsights) {
          await storage.deleteTwinInsight(insight.id);
        }
      } else {
        // Create new twin
        twin = await storage.createDigitalTwin({
          userId,
          twinId: `twin_${userId}_${Date.now()}`,
          healthScore: analysis.healthScore,
          modelVersion: "1.0",
          lastSync: new Date(),
          isActive: true,
        });
      }

      // Add updated insights
      for (const insight of analysis.insights) {
        await storage.createTwinInsight({
          twinId: twin.id,
          ...insight,
        });
      }

      // Generate fresh predictions
      const predictions = await generateHealthPredictions(userId, records);
      for (const prediction of predictions) {
        await storage.createHealthPrediction({
          twinId: twin.id,
          ...prediction,
          factors: JSON.stringify(prediction.factors),
          recommendations: JSON.stringify(prediction.recommendations),
        });
      }

      res.json({ 
        message: "Digital twin synchronized successfully",
        twinId: twin.twinId,
        healthScore: twin.healthScore 
      });
    } catch (error) {
      console.error("Error syncing digital twin:", error);
      res.status(500).json({ message: "Failed to sync digital twin" });
    }
  });

  // EHR Integration API routes
  app.get('/api/ehr/connections', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const connections = await storage.getEhrConnections(userId);
      res.json(connections);
    } catch (error) {
      console.error("Error fetching EHR connections:", error);
      res.status(500).json({ message: "Failed to fetch EHR connections" });
    }
  });

  app.post('/api/ehr/connect', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { ehrSystem, facilityName, facilityId, apiEndpoint, patientId, mrn } = req.body;

      if (!ehrSystem || !facilityName) {
        return res.status(400).json({ message: "EHR system and facility name are required" });
      }

      // Generate OAuth authorization URL
      const redirectUri = `${req.protocol}://${req.get('host')}/api/ehr/callback`;
      const authUrl = await ehrService.generateAuthUrl(ehrSystem, facilityId || 'default', redirectUri);

      // Create pending connection
      const connection = await storage.createEhrConnection({
        userId,
        ehrSystem,
        facilityName,
        facilityId,
        apiEndpoint,
        patientId,
        mrn,
        connectionStatus: 'pending',
        syncEnabled: true,
        consentGiven: false
      });

      res.json({
        connectionId: connection.id,
        authUrl,
        message: "Authorization URL generated. Please complete OAuth flow."
      });
    } catch (error) {
      console.error("Error creating EHR connection:", error);
      res.status(500).json({ message: "Failed to create EHR connection" });
    }
  });

  app.get('/api/ehr/callback', async (req: any, res) => {
    try {
      const { code, state, error } = req.query;

      if (error) {
        return res.redirect(`/?error=${encodeURIComponent(error)}`);
      }

      if (!code) {
        return res.redirect('/?error=authorization_failed');
      }

      // Exchange code for tokens (this would be enhanced with state validation)
      const tokens = await ehrService.exchangeCodeForTokens(
        'epic', // This would be determined from state
        code,
        `${req.protocol}://${req.get('host')}/api/ehr/callback`
      );

      // Update connection with tokens
      // This is simplified - in practice, you'd match the connection using state parameter
      res.redirect('/?ehr_connected=true');
    } catch (error) {
      console.error("Error in OAuth callback:", error);
      res.redirect('/?error=connection_failed');
    }
  });

  app.post('/api/ehr/sync/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;

      // Verify connection ownership
      const connection = await storage.getEhrConnection(connectionId);
      if (!connection || connection.userId !== userId) {
        return res.status(404).json({ message: "Connection not found" });
      }

      // Start synchronization (this runs in the background)
      ehrService.performSync(connectionId, 'manual').catch(error => {
        console.error('Background sync error:', error);
      });

      res.json({ message: "Synchronization started" });
    } catch (error) {
      console.error("Error starting EHR sync:", error);
      res.status(500).json({ message: "Failed to start synchronization" });
    }
  });

  app.get('/api/ehr/sync-logs/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;

      // Verify connection ownership
      const connection = await storage.getEhrConnection(connectionId);
      if (!connection || connection.userId !== userId) {
        return res.status(404).json({ message: "Connection not found" });
      }

      const logs = await storage.getEhrSyncLogs(connectionId);
      res.json(logs);
    } catch (error) {
      console.error("Error fetching sync logs:", error);
      res.status(500).json({ message: "Failed to fetch sync logs" });
    }
  });

  app.patch('/api/ehr/connections/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;
      const { syncEnabled } = req.body;

      // Verify connection ownership
      const connection = await storage.getEhrConnection(connectionId);
      if (!connection || connection.userId !== userId) {
        return res.status(404).json({ message: "Connection not found" });
      }

      const updatedConnection = await storage.updateEhrConnection(connectionId, {
        syncEnabled
      });

      res.json(updatedConnection);
    } catch (error) {
      console.error("Error updating EHR connection:", error);
      res.status(500).json({ message: "Failed to update connection" });
    }
  });

  app.delete('/api/ehr/connections/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;

      await storage.deleteEhrConnection(connectionId, userId);
      res.json({ message: "Connection deleted successfully" });
    } catch (error) {
      console.error("Error deleting EHR connection:", error);
      res.status(500).json({ message: "Failed to delete connection" });
    }
  });

  // Get FHIR resources for a connection
  app.get('/api/ehr/resources/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;
      const { resourceType } = req.query;

      // Verify connection ownership
      const connection = await storage.getEhrConnection(connectionId);
      if (!connection || connection.userId !== userId) {
        return res.status(404).json({ message: "Connection not found" });
      }

      const resources = await storage.getFhirResources(connectionId, resourceType);
      res.json(resources);
    } catch (error) {
      console.error("Error fetching FHIR resources:", error);
      res.status(500).json({ message: "Failed to fetch resources" });
    }
  });

  // Wearable Integration API routes
  app.get('/api/wearables/connections', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const connections = await storage.getWearableConnections(userId);
      res.json(connections);
    } catch (error) {
      console.error("Error fetching wearable connections:", error);
      res.status(500).json({ message: "Failed to fetch wearable connections" });
    }
  });

  app.post('/api/wearables/connect', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { deviceType, deviceModel, accountEmail, dataTypes, syncFrequency } = req.body;

      if (!deviceType || !accountEmail) {
        return res.status(400).json({ message: "Device type and account email are required" });
      }

      // Generate OAuth authorization URL
      const redirectUri = `${req.protocol}://${req.get('host')}/api/wearables/callback`;
      const authUrl = await wearableService.generateAuthUrl(deviceType, redirectUri);

      // Create pending connection
      const connection = await storage.createWearableConnection({
        userId,
        deviceType,
        deviceModel,
        accountEmail,
        dataTypes: JSON.stringify(dataTypes || []),
        syncFrequency: syncFrequency || 'hourly',
        connectionStatus: 'pending',
        syncEnabled: true,
        consentGiven: false
      });

      res.json({
        connectionId: connection.id,
        authUrl,
        message: "Authorization URL generated. Please complete OAuth flow."
      });
    } catch (error) {
      console.error("Error creating wearable connection:", error);
      res.status(500).json({ message: "Failed to create wearable connection" });
    }
  });

  app.get('/api/wearables/callback', async (req: any, res) => {
    try {
      const { code, state, error } = req.query;

      if (error) {
        return res.redirect(`/?error=${encodeURIComponent(error)}`);
      }

      if (!code) {
        return res.redirect('/?error=authorization_failed');
      }

      // Exchange code for tokens (this would be enhanced with state validation)
      const tokens = await wearableService.exchangeCodeForTokens(
        'fitbit', // This would be determined from state
        code,
        `${req.protocol}://${req.get('host')}/api/wearables/callback`
      );

      // Update connection with tokens
      // This is simplified - in practice, you'd match the connection using state parameter
      res.redirect('/?wearable_connected=true');
    } catch (error) {
      console.error("Error in wearable OAuth callback:", error);
      res.redirect('/?error=connection_failed');
    }
  });

  app.post('/api/wearables/sync/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;

      // Verify connection ownership
      const connection = await storage.getWearableConnection(connectionId);
      if (!connection || connection.userId !== userId) {
        return res.status(404).json({ message: "Connection not found" });
      }

      // Start synchronization (this runs in the background)
      wearableService.performSync(connectionId, 'manual').catch(error => {
        console.error('Background wearable sync error:', error);
      });

      res.json({ message: "Synchronization started" });
    } catch (error) {
      console.error("Error starting wearable sync:", error);
      res.status(500).json({ message: "Failed to start synchronization" });
    }
  });

  app.get('/api/wearables/sync-logs/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;

      // Verify connection ownership
      const connection = await storage.getWearableConnection(connectionId);
      if (!connection || connection.userId !== userId) {
        return res.status(404).json({ message: "Connection not found" });
      }

      const logs = await storage.getWearableSyncLogs(connectionId);
      res.json(logs);
    } catch (error) {
      console.error("Error fetching wearable sync logs:", error);
      res.status(500).json({ message: "Failed to fetch sync logs" });
    }
  });

  app.get('/api/wearables/data/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;
      const { dataType, limit } = req.query;

      // Verify connection ownership
      const connection = await storage.getWearableConnection(connectionId);
      if (!connection || connection.userId !== userId) {
        return res.status(404).json({ message: "Connection not found" });
      }

      const data = await storage.getWearableData(
        connectionId, 
        dataType as string, 
        limit ? parseInt(limit as string) : undefined
      );
      res.json(data);
    } catch (error) {
      console.error("Error fetching wearable data:", error);
      res.status(500).json({ message: "Failed to fetch wearable data" });
    }
  });

  app.patch('/api/wearables/connections/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;
      const { syncEnabled, syncFrequency, dataTypes } = req.body;

      // Verify connection ownership
      const connection = await storage.getWearableConnection(connectionId);
      if (!connection || connection.userId !== userId) {
        return res.status(404).json({ message: "Connection not found" });
      }

      const updates: any = {};
      if (syncEnabled !== undefined) updates.syncEnabled = syncEnabled;
      if (syncFrequency !== undefined) updates.syncFrequency = syncFrequency;
      if (dataTypes !== undefined) updates.dataTypes = JSON.stringify(dataTypes);

      const updatedConnection = await storage.updateWearableConnection(connectionId, updates);
      res.json(updatedConnection);
    } catch (error) {
      console.error("Error updating wearable connection:", error);
      res.status(500).json({ message: "Failed to update connection" });
    }
  });

  app.delete('/api/wearables/connections/:connectionId', isAuthenticated, async (req: any, res) => {
    try {
      const connectionId = parseInt(req.params.connectionId);
      const userId = req.user.claims.sub;

      await storage.deleteWearableConnection(connectionId, userId);
      res.json({ message: "Connection deleted successfully" });
    } catch (error) {
      console.error("Error deleting wearable connection:", error);
      res.status(500).json({ message: "Failed to delete connection" });
    }
  });

  // Medical Research routes
  app.post('/api/medical-research/query', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { question, category } = req.body;

      if (!question || !category) {
        return res.status(400).json({ message: "Question and category are required" });
      }

      // Start research query (async processing)
      const queryId = await medicalResearchAI.conductResearch(userId, question, category);
      
      res.json({ queryId, status: "started" });
    } catch (error) {
      console.error("Error starting medical research:", error);
      res.status(500).json({ message: "Failed to start research query" });
    }
  });

  app.get('/api/medical-research/history', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const history = await medicalResearchAI.getResearchHistory(userId);
      res.json(history);
    } catch (error) {
      console.error("Error getting research history:", error);
      res.status(500).json({ message: "Failed to get research history" });
    }
  });

  app.get('/api/medical-research/query/:queryId', isAuthenticated, async (req: any, res) => {
    try {
      const queryId = req.params.queryId;
      const query = await medicalResearchAI.getResearchQuery(queryId);
      
      if (!query) {
        return res.status(404).json({ message: "Research query not found" });
      }
      
      res.json(query);
    } catch (error) {
      console.error("Error getting research query:", error);
      res.status(500).json({ message: "Failed to get research query" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
