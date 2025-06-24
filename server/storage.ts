import {
  users,
  medicalRecords,
  recordShares,
  chatMessages,
  auditLogs,
  type User,
  type UpsertUser,
  type MedicalRecord,
  type InsertMedicalRecord,
  type RecordShare,
  type InsertRecordShare,
  type ChatMessage,
  type InsertChatMessage,
  type AuditLog,
  type InsertAuditLog,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, gte, or } from "drizzle-orm";

export interface IStorage {
  // User operations (mandatory for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;

  // Medical Records operations
  createMedicalRecord(record: InsertMedicalRecord): Promise<MedicalRecord>;
  getMedicalRecords(userId: string): Promise<MedicalRecord[]>;
  getMedicalRecord(id: number, userId: string): Promise<MedicalRecord | undefined>;
  updateMedicalRecord(id: number, updates: Partial<MedicalRecord>): Promise<MedicalRecord>;
  deleteMedicalRecord(id: number, userId: string): Promise<void>;

  // Record Sharing operations
  createRecordShare(share: InsertRecordShare): Promise<RecordShare>;
  getActiveShares(userId: string): Promise<RecordShare[]>;
  getShareByAccessCode(accessCode: string): Promise<RecordShare | undefined>;
  revokeShare(shareId: number, userId: string): Promise<void>;
  markShareAccessed(shareId: number): Promise<void>;

  // Chat operations
  createChatMessage(message: InsertChatMessage): Promise<ChatMessage>;
  getChatMessages(userId: string, limit?: number): Promise<ChatMessage[]>;
  clearChatHistory(userId: string): Promise<void>;

  // Audit operations
  createAuditLog(log: InsertAuditLog): Promise<AuditLog>;
  getAuditLogs(userId: string, limit?: number): Promise<AuditLog[]>;

  // Stats operations
  getUserStats(userId: string): Promise<{
    totalRecords: number;
    activeShares: number;
    storageUsed: number;
    lastUpload?: Date;
  }>;

  // Pharmacy connection operations
  createPharmacyConnection(connection: InsertPharmacyConnection): Promise<PharmacyConnection>;
  getPharmacyConnections(userId: string): Promise<PharmacyConnection[]>;
  updatePharmacyConnection(id: number, updates: Partial<PharmacyConnection>): Promise<PharmacyConnection>;
  deletePharmacyConnection(id: number, userId: string): Promise<void>;

  // Medication operations
  createMedication(medication: InsertMedication): Promise<Medication>;
  getMedications(userId: string): Promise<Medication[]>;
  getMedicationWithFills(medicationId: number, userId: string): Promise<Medication & { fills: MedicationFill[] } | undefined>;
  updateMedication(id: number, updates: Partial<Medication>): Promise<Medication>;

  // Medication fill operations
  createMedicationFill(fill: InsertMedicationFill): Promise<MedicationFill>;
  getMedicationFills(userId: string, medicationId?: number): Promise<MedicationFill[]>;
  syncPharmacyData(userId: string, pharmacyId: number): Promise<{ newFills: number; updatedMedications: number }>;

  // Hospital connection operations
  createHospitalConnection(connection: InsertHospitalConnection): Promise<HospitalConnection>;
  getHospitalConnections(userId: string): Promise<HospitalConnection[]>;
  updateHospitalConnection(id: number, updates: Partial<HospitalConnection>): Promise<HospitalConnection>;
  deleteHospitalConnection(id: number, userId: string): Promise<void>;

  // Discharge record operations
  createDischargeRecord(record: InsertDischargeRecord): Promise<DischargeRecord>;
  getDischargeRecords(userId: string): Promise<DischargeRecord[]>;
  getDischargeRecord(id: number, userId: string): Promise<DischargeRecord | undefined>;
  updateDischargeRecord(id: number, updates: Partial<DischargeRecord>): Promise<DischargeRecord>;
  
  // Discharge request token operations
  createDischargeRequestToken(token: InsertDischargeRequestToken): Promise<DischargeRequestToken>;
  getDischargeRequestToken(token: string): Promise<DischargeRequestToken | undefined>;
  markTokenAsUsed(tokenId: number): Promise<void>;
  generateDischargeLink(userId: string, hospitalId: string, patientMrn: string): Promise<string>;
}

export class DatabaseStorage implements IStorage {
  // User operations (mandatory for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Medical Records operations
  async createMedicalRecord(record: InsertMedicalRecord): Promise<MedicalRecord> {
    const [medicalRecord] = await db
      .insert(medicalRecords)
      .values(record)
      .returning();
    return medicalRecord;
  }

  async getMedicalRecords(userId: string): Promise<MedicalRecord[]> {
    return await db
      .select()
      .from(medicalRecords)
      .where(eq(medicalRecords.userId, userId))
      .orderBy(desc(medicalRecords.createdAt));
  }

  async getMedicalRecord(id: number, userId: string): Promise<MedicalRecord | undefined> {
    const [record] = await db
      .select()
      .from(medicalRecords)
      .where(and(eq(medicalRecords.id, id), eq(medicalRecords.userId, userId)));
    return record;
  }

  async updateMedicalRecord(id: number, updates: Partial<MedicalRecord>): Promise<MedicalRecord> {
    const [record] = await db
      .update(medicalRecords)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(medicalRecords.id, id))
      .returning();
    return record;
  }

  async deleteMedicalRecord(id: number, userId: string): Promise<void> {
    await db
      .delete(medicalRecords)
      .where(and(eq(medicalRecords.id, id), eq(medicalRecords.userId, userId)));
  }

  // Record Sharing operations
  async createRecordShare(share: InsertRecordShare): Promise<RecordShare> {
    const [recordShare] = await db
      .insert(recordShares)
      .values(share)
      .returning();
    return recordShare;
  }

  async getActiveShares(userId: string): Promise<RecordShare[]> {
    return await db
      .select()
      .from(recordShares)
      .where(
        and(
          eq(recordShares.userId, userId),
          eq(recordShares.isActive, true),
          gte(recordShares.expiresAt, new Date())
        )
      )
      .orderBy(desc(recordShares.createdAt));
  }

  async getShareByAccessCode(accessCode: string): Promise<RecordShare | undefined> {
    const [share] = await db
      .select()
      .from(recordShares)
      .where(
        and(
          eq(recordShares.accessCode, accessCode),
          eq(recordShares.isActive, true),
          gte(recordShares.expiresAt, new Date())
        )
      );
    return share;
  }

  async revokeShare(shareId: number, userId: string): Promise<void> {
    await db
      .update(recordShares)
      .set({ isActive: false })
      .where(and(eq(recordShares.id, shareId), eq(recordShares.userId, userId)));
  }

  async markShareAccessed(shareId: number): Promise<void> {
    await db
      .update(recordShares)
      .set({ accessedAt: new Date() })
      .where(eq(recordShares.id, shareId));
  }

  // Chat operations
  async createChatMessage(message: InsertChatMessage): Promise<ChatMessage> {
    const [chatMessage] = await db
      .insert(chatMessages)
      .values(message)
      .returning();
    return chatMessage;
  }

  async getChatMessages(userId: string, limit: number = 50): Promise<ChatMessage[]> {
    return await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.userId, userId))
      .orderBy(desc(chatMessages.createdAt))
      .limit(limit);
  }

  async clearChatHistory(userId: string): Promise<void> {
    await db
      .delete(chatMessages)
      .where(eq(chatMessages.userId, userId));
  }

  // Audit operations
  async createAuditLog(log: InsertAuditLog): Promise<AuditLog> {
    const [auditLog] = await db
      .insert(auditLogs)
      .values(log)
      .returning();
    return auditLog;
  }

  async getAuditLogs(userId: string, limit: number = 100): Promise<AuditLog[]> {
    return await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, userId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);
  }

  // Stats operations
  async getUserStats(userId: string): Promise<{
    totalRecords: number;
    activeShares: number;
    storageUsed: number;
    lastUpload?: Date;
  }> {
    const records = await this.getMedicalRecords(userId);
    const shares = await this.getActiveShares(userId);
    
    const totalRecords = records.length;
    const activeShares = shares.length;
    const storageUsed = records.reduce((total, record) => total + (record.fileSize || 0), 0);
    const lastUpload = records.length > 0 ? records[0].createdAt || undefined : undefined;

    return {
      totalRecords,
      activeShares,
      storageUsed,
      lastUpload,
    };
  }
}

export const storage = new DatabaseStorage();
