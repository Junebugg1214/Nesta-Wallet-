import {
  users,
  medicalRecords,
  recordShares,
  chatMessages,
  auditLogs,
  pharmacyConnections,
  medications,
  medicationFills,
  hospitalConnections,
  dischargeRecords,
  dischargeRequestTokens,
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
  type PharmacyConnection,
  type InsertPharmacyConnection,
  type Medication,
  type InsertMedication,
  type MedicationFill,
  type InsertMedicationFill,
  type HospitalConnection,
  type InsertHospitalConnection,
  type DischargeRecord,
  type InsertDischargeRecord,
  type DischargeRequestToken,
  type InsertDischargeRequestToken,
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
    console.log('Looking for access code:', accessCode);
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
    console.log('Found share:', share);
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

  // Pharmacy connection operations
  async createPharmacyConnection(connection: InsertPharmacyConnection): Promise<PharmacyConnection> {
    const [pharmacy] = await db
      .insert(pharmacyConnections)
      .values(connection)
      .returning();
    return pharmacy;
  }

  async getPharmacyConnections(userId: string): Promise<PharmacyConnection[]> {
    return await db
      .select()
      .from(pharmacyConnections)
      .where(eq(pharmacyConnections.userId, userId))
      .orderBy(desc(pharmacyConnections.createdAt));
  }

  async updatePharmacyConnection(id: number, updates: Partial<PharmacyConnection>): Promise<PharmacyConnection> {
    const [pharmacy] = await db
      .update(pharmacyConnections)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(pharmacyConnections.id, id))
      .returning();
    return pharmacy;
  }

  async deletePharmacyConnection(id: number, userId: string): Promise<void> {
    await db
      .delete(pharmacyConnections)
      .where(and(eq(pharmacyConnections.id, id), eq(pharmacyConnections.userId, userId)));
  }

  // Medication operations
  async createMedication(medication: InsertMedication): Promise<Medication> {
    const [med] = await db
      .insert(medications)
      .values(medication)
      .returning();
    return med;
  }

  async getMedications(userId: string): Promise<Medication[]> {
    return await db
      .select()
      .from(medications)
      .where(eq(medications.userId, userId))
      .orderBy(desc(medications.createdAt));
  }

  async getMedicationWithFills(medicationId: number, userId: string): Promise<Medication & { fills: MedicationFill[] } | undefined> {
    const [medication] = await db
      .select()
      .from(medications)
      .where(and(eq(medications.id, medicationId), eq(medications.userId, userId)));

    if (!medication) return undefined;

    const fills = await db
      .select()
      .from(medicationFills)
      .where(eq(medicationFills.medicationId, medicationId))
      .orderBy(desc(medicationFills.fillDate));

    return { ...medication, fills };
  }

  async updateMedication(id: number, updates: Partial<Medication>): Promise<Medication> {
    const [medication] = await db
      .update(medications)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(medications.id, id))
      .returning();
    return medication;
  }

  // Medication fill operations
  async createMedicationFill(fill: InsertMedicationFill): Promise<MedicationFill> {
    const [medicationFill] = await db
      .insert(medicationFills)
      .values(fill)
      .returning();
    return medicationFill;
  }

  async getMedicationFills(userId: string, medicationId?: number): Promise<MedicationFill[]> {
    let query = db
      .select({
        id: medicationFills.id,
        medicationId: medicationFills.medicationId,
        pharmacyConnectionId: medicationFills.pharmacyConnectionId,
        fillDate: medicationFills.fillDate,
        quantityFilled: medicationFills.quantityFilled,
        daysSupply: medicationFills.daysSupply,
        copayAmount: medicationFills.copayAmount,
        insuranceCovered: medicationFills.insuranceCovered,
        totalCost: medicationFills.totalCost,
        rxNumber: medicationFills.rxNumber,
        lotNumber: medicationFills.lotNumber,
        expirationDate: medicationFills.expirationDate,
        pharmacistName: medicationFills.pharmacistName,
        isPartialFill: medicationFills.isPartialFill,
        fillMethod: medicationFills.fillMethod,
        syncedAt: medicationFills.syncedAt,
        createdAt: medicationFills.createdAt,
      })
      .from(medicationFills)
      .innerJoin(medications, eq(medicationFills.medicationId, medications.id))
      .where(eq(medications.userId, userId));

    if (medicationId) {
      query = query.where(eq(medicationFills.medicationId, medicationId));
    }

    return await query.orderBy(desc(medicationFills.fillDate));
  }

  async syncPharmacyData(userId: string, pharmacyId: number): Promise<{ newFills: number; updatedMedications: number }> {
    // Mock implementation for pharmacy sync
    // In production, this would integrate with pharmacy APIs
    return { newFills: 0, updatedMedications: 0 };
  }

  // Hospital connection operations
  async createHospitalConnection(connection: InsertHospitalConnection): Promise<HospitalConnection> {
    const [hospital] = await db
      .insert(hospitalConnections)
      .values(connection)
      .returning();
    return hospital;
  }

  async getHospitalConnections(userId: string): Promise<HospitalConnection[]> {
    return await db
      .select()
      .from(hospitalConnections)
      .where(eq(hospitalConnections.userId, userId))
      .orderBy(desc(hospitalConnections.createdAt));
  }

  async updateHospitalConnection(id: number, updates: Partial<HospitalConnection>): Promise<HospitalConnection> {
    const [hospital] = await db
      .update(hospitalConnections)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(hospitalConnections.id, id))
      .returning();
    return hospital;
  }

  async deleteHospitalConnection(id: number, userId: string): Promise<void> {
    await db
      .delete(hospitalConnections)
      .where(and(eq(hospitalConnections.id, id), eq(hospitalConnections.userId, userId)));
  }

  // Discharge record operations
  async createDischargeRecord(record: InsertDischargeRecord): Promise<DischargeRecord> {
    const [discharge] = await db
      .insert(dischargeRecords)
      .values(record)
      .returning();
    return discharge;
  }

  async getDischargeRecords(userId: string): Promise<DischargeRecord[]> {
    return await db
      .select()
      .from(dischargeRecords)
      .where(eq(dischargeRecords.userId, userId))
      .orderBy(desc(dischargeRecords.createdAt));
  }

  async getDischargeRecord(id: number, userId: string): Promise<DischargeRecord | undefined> {
    const [record] = await db
      .select()
      .from(dischargeRecords)
      .where(and(eq(dischargeRecords.id, id), eq(dischargeRecords.userId, userId)));
    return record;
  }

  async updateDischargeRecord(id: number, updates: Partial<DischargeRecord>): Promise<DischargeRecord> {
    const [record] = await db
      .update(dischargeRecords)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(dischargeRecords.id, id))
      .returning();
    return record;
  }

  // Discharge request token operations
  async createDischargeRequestToken(token: InsertDischargeRequestToken): Promise<DischargeRequestToken> {
    const [requestToken] = await db
      .insert(dischargeRequestTokens)
      .values(token)
      .returning();
    return requestToken;
  }

  async getDischargeRequestToken(token: string): Promise<DischargeRequestToken | undefined> {
    const [requestToken] = await db
      .select()
      .from(dischargeRequestTokens)
      .where(eq(dischargeRequestTokens.token, token));
    return requestToken;
  }

  async markTokenAsUsed(tokenId: number): Promise<void> {
    await db
      .update(dischargeRequestTokens)
      .set({ 
        used: true, 
        usedAt: new Date() 
      })
      .where(eq(dischargeRequestTokens.id, tokenId));
  }

  async generateDischargeLink(userId: string, hospitalId: string, patientMrn: string): Promise<string> {
    const token = crypto.randomUUID();
    
    await this.createDischargeRequestToken({
      userId,
      hospitalId,
      patientMrn,
      token,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      used: false
    });

    return `https://nestawallet.com/discharge/submit/${token}`;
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
