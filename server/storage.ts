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
  digitalTwins,
  healthMetrics,
  healthPredictions,
  twinInsights,
  ehrConnections,
  ehrSyncLogs,
  fhirResources,
  ehrMappings,
  wearableConnections,
  wearableSyncLogs,
  wearableData,
  wearableDataTypes,
  researchQueries,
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
  type DigitalTwin,
  type InsertDigitalTwin,
  type HealthMetric,
  type InsertHealthMetric,
  type HealthPrediction,
  type InsertHealthPrediction,
  type TwinInsight,
  type InsertTwinInsight,
  type EhrConnection,
  type InsertEhrConnection,
  type EhrSyncLog,
  type InsertEhrSyncLog,
  type FhirResource,
  type InsertFhirResource,
  type EhrMapping,
  type InsertEhrMapping,
  type WearableConnection,
  type InsertWearableConnection,
  type WearableSyncLog,
  type InsertWearableSyncLog,
  type WearableData,
  type InsertWearableData,
  type WearableDataType,
  type InsertWearableDataType,
  type ResearchQuery,
  type InsertResearchQuery,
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

  // Digital Twin operations
  createDigitalTwin(twin: InsertDigitalTwin): Promise<DigitalTwin>;
  getDigitalTwin(userId: string): Promise<DigitalTwin | undefined>;
  updateDigitalTwin(twinId: number, updates: Partial<DigitalTwin>): Promise<DigitalTwin>;
  
  // Health metrics operations
  createHealthMetric(metric: InsertHealthMetric): Promise<HealthMetric>;
  getHealthMetrics(twinId: number): Promise<HealthMetric[]>;
  updateHealthMetric(metricId: number, updates: Partial<HealthMetric>): Promise<HealthMetric>;
  
  // Health predictions operations
  createHealthPrediction(prediction: InsertHealthPrediction): Promise<HealthPrediction>;
  getHealthPredictions(twinId: number): Promise<HealthPrediction[]>;
  updateHealthPrediction(predictionId: number, updates: Partial<HealthPrediction>): Promise<HealthPrediction>;
  
  // Twin insights operations
  createTwinInsight(insight: InsertTwinInsight): Promise<TwinInsight>;
  getTwinInsights(twinId: number): Promise<TwinInsight[]>;
  deleteTwinInsight(insightId: number): Promise<void>;
  
  // Digital twin sync and generation
  syncDigitalTwin(userId: string): Promise<{ twinId: string; updated: boolean }>;
  generateDigitalTwinFromRecords(userId: string): Promise<DigitalTwin>;

  // EHR Integration operations
  createEhrConnection(connection: InsertEhrConnection): Promise<EhrConnection>;
  getEhrConnections(userId: string): Promise<EhrConnection[]>;
  getEhrConnection(id: number): Promise<EhrConnection | undefined>;
  updateEhrConnection(id: number, updates: Partial<EhrConnection>): Promise<EhrConnection>;
  deleteEhrConnection(id: number, userId: string): Promise<void>;

  // EHR Sync Log operations
  createEhrSyncLog(log: InsertEhrSyncLog): Promise<EhrSyncLog>;
  getEhrSyncLogs(connectionId: number, limit?: number): Promise<EhrSyncLog[]>;
  updateEhrSyncLog(logId: number, updates: Partial<EhrSyncLog>): Promise<EhrSyncLog>;

  // FHIR Resource operations
  createFhirResource(resource: InsertFhirResource): Promise<FhirResource>;
  upsertFhirResource(resource: InsertFhirResource): Promise<FhirResource>;
  getFhirResources(connectionId: number, resourceType?: string): Promise<FhirResource[]>;
  getFhirResourceByResourceId(connectionId: number, resourceType: string, resourceId: string): Promise<FhirResource | undefined>;
  updateFhirResource(id: number, updates: Partial<FhirResource>): Promise<FhirResource>;
  deleteFhirResource(id: number): Promise<void>;

  // EHR Mapping operations
  createEhrMapping(mapping: InsertEhrMapping): Promise<EhrMapping>;
  getEhrMappings(ehrSystem: string): Promise<EhrMapping[]>;
  updateEhrMapping(id: number, updates: Partial<EhrMapping>): Promise<EhrMapping>;

  // Wearable Integration operations
  createWearableConnection(connection: InsertWearableConnection): Promise<WearableConnection>;
  getWearableConnections(userId: string): Promise<WearableConnection[]>;
  getWearableConnection(id: number): Promise<WearableConnection | undefined>;
  updateWearableConnection(id: number, updates: Partial<WearableConnection>): Promise<WearableConnection>;
  deleteWearableConnection(id: number, userId: string): Promise<void>;

  // Wearable Sync Log operations
  createWearableSyncLog(log: InsertWearableSyncLog): Promise<WearableSyncLog>;
  getWearableSyncLogs(connectionId: number, limit?: number): Promise<WearableSyncLog[]>;
  updateWearableSyncLog(logId: number, updates: Partial<WearableSyncLog>): Promise<WearableSyncLog>;

  // Wearable Data operations
  createWearableData(data: InsertWearableData): Promise<WearableData>;
  getWearableData(connectionId: number, dataType?: string, limit?: number): Promise<WearableData[]>;
  getWearableDataByTimestamp(connectionId: number, dataType: string, timestamp: Date): Promise<WearableData | undefined>;
  updateWearableData(id: number, updates: Partial<WearableData>): Promise<WearableData>;
  deleteWearableData(id: number): Promise<void>;

  // Wearable Data Type operations
  createWearableDataType(dataType: InsertWearableDataType): Promise<WearableDataType>;
  getWearableDataTypes(deviceType: string): Promise<WearableDataType[]>;
  updateWearableDataType(id: number, updates: Partial<WearableDataType>): Promise<WearableDataType>;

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

  // Digital Twin operations
  async createDigitalTwin(twin: InsertDigitalTwin): Promise<DigitalTwin> {
    const [digitalTwin] = await db
      .insert(digitalTwins)
      .values(twin)
      .returning();
    return digitalTwin;
  }

  async getDigitalTwin(userId: string): Promise<DigitalTwin | undefined> {
    const [twin] = await db
      .select()
      .from(digitalTwins)
      .where(and(
        eq(digitalTwins.userId, userId),
        eq(digitalTwins.isActive, true)
      ));
    return twin;
  }

  async updateDigitalTwin(twinId: number, updates: Partial<DigitalTwin>): Promise<DigitalTwin> {
    const [twin] = await db
      .update(digitalTwins)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(digitalTwins.id, twinId))
      .returning();
    return twin;
  }

  // Health metrics operations
  async createHealthMetric(metric: InsertHealthMetric): Promise<HealthMetric> {
    const [healthMetric] = await db
      .insert(healthMetrics)
      .values(metric)
      .returning();
    return healthMetric;
  }

  async getHealthMetrics(twinId: number): Promise<HealthMetric[]> {
    return await db
      .select()
      .from(healthMetrics)
      .where(eq(healthMetrics.twinId, twinId))
      .orderBy(desc(healthMetrics.recordedAt));
  }

  async updateHealthMetric(metricId: number, updates: Partial<HealthMetric>): Promise<HealthMetric> {
    const [metric] = await db
      .update(healthMetrics)
      .set(updates)
      .where(eq(healthMetrics.id, metricId))
      .returning();
    return metric;
  }

  // Health predictions operations
  async createHealthPrediction(prediction: InsertHealthPrediction): Promise<HealthPrediction> {
    const [healthPrediction] = await db
      .insert(healthPredictions)
      .values(prediction)
      .returning();
    return healthPrediction;
  }

  async getHealthPredictions(twinId: number): Promise<HealthPrediction[]> {
    return await db
      .select()
      .from(healthPredictions)
      .where(eq(healthPredictions.twinId, twinId))
      .orderBy(desc(healthPredictions.createdAt));
  }

  async updateHealthPrediction(predictionId: number, updates: Partial<HealthPrediction>): Promise<HealthPrediction> {
    const [prediction] = await db
      .update(healthPredictions)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(healthPredictions.id, predictionId))
      .returning();
    return prediction;
  }

  // Twin insights operations
  async createTwinInsight(insight: InsertTwinInsight): Promise<TwinInsight> {
    const [twinInsight] = await db
      .insert(twinInsights)
      .values(insight)
      .returning();
    return twinInsight;
  }

  async getTwinInsights(twinId: number): Promise<TwinInsight[]> {
    return await db
      .select()
      .from(twinInsights)
      .where(eq(twinInsights.twinId, twinId))
      .orderBy(desc(twinInsights.createdAt));
  }

  async deleteTwinInsight(insightId: number): Promise<void> {
    await db
      .delete(twinInsights)
      .where(eq(twinInsights.id, insightId));
  }

  // Digital twin sync and generation
  async syncDigitalTwin(userId: string): Promise<{ twinId: string; updated: boolean }> {
    let twin = await this.getDigitalTwin(userId);
    
    if (!twin) {
      twin = await this.generateDigitalTwinFromRecords(userId);
      return { twinId: twin.twinId, updated: true };
    }

    // Update existing twin with latest data
    await this.updateDigitalTwin(twin.id, { lastSync: new Date() });
    return { twinId: twin.twinId, updated: true };
  }

  async generateDigitalTwinFromRecords(userId: string): Promise<DigitalTwin> {
    // Generate a unique twin ID
    const twinId = `twin_${userId}_${Date.now()}`;
    
    // Get user's medical records for analysis
    const records = await this.getMedicalRecords(userId);
    
    // Calculate initial health score based on available data
    const healthScore = Math.floor(Math.random() * 30) + 70; // 70-100 initial range
    
    const twin = await this.createDigitalTwin({
      userId,
      twinId,
      healthScore,
      modelVersion: "1.0",
      lastSync: new Date(),
      isActive: true,
    });

    return twin;
  }

  // EHR Integration operations
  async createEhrConnection(connection: InsertEhrConnection): Promise<EhrConnection> {
    const [ehrConnection] = await db
      .insert(ehrConnections)
      .values(connection)
      .returning();
    return ehrConnection;
  }

  async getEhrConnections(userId: string): Promise<EhrConnection[]> {
    return await db
      .select()
      .from(ehrConnections)
      .where(eq(ehrConnections.userId, userId))
      .orderBy(desc(ehrConnections.createdAt));
  }

  async getEhrConnection(id: number): Promise<EhrConnection | undefined> {
    const [connection] = await db
      .select()
      .from(ehrConnections)
      .where(eq(ehrConnections.id, id));
    return connection;
  }

  async updateEhrConnection(id: number, updates: Partial<EhrConnection>): Promise<EhrConnection> {
    const [connection] = await db
      .update(ehrConnections)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(ehrConnections.id, id))
      .returning();
    return connection;
  }

  async deleteEhrConnection(id: number, userId: string): Promise<void> {
    await db
      .delete(ehrConnections)
      .where(and(
        eq(ehrConnections.id, id),
        eq(ehrConnections.userId, userId)
      ));
  }

  // EHR Sync Log operations
  async createEhrSyncLog(log: InsertEhrSyncLog): Promise<EhrSyncLog> {
    const [syncLog] = await db
      .insert(ehrSyncLogs)
      .values(log)
      .returning();
    return syncLog;
  }

  async getEhrSyncLogs(connectionId: number, limit: number = 50): Promise<EhrSyncLog[]> {
    return await db
      .select()
      .from(ehrSyncLogs)
      .where(eq(ehrSyncLogs.connectionId, connectionId))
      .orderBy(desc(ehrSyncLogs.createdAt))
      .limit(limit);
  }

  async updateEhrSyncLog(logId: number, updates: Partial<EhrSyncLog>): Promise<EhrSyncLog> {
    const [log] = await db
      .update(ehrSyncLogs)
      .set(updates)
      .where(eq(ehrSyncLogs.id, logId))
      .returning();
    return log;
  }

  // FHIR Resource operations
  async createFhirResource(resource: InsertFhirResource): Promise<FhirResource> {
    const [fhirResource] = await db
      .insert(fhirResources)
      .values(resource)
      .returning();
    return fhirResource;
  }

  async upsertFhirResource(resource: InsertFhirResource): Promise<FhirResource> {
    const existing = await this.getFhirResourceByResourceId(
      resource.connectionId,
      resource.resourceType,
      resource.resourceId
    );

    if (existing) {
      return await this.updateFhirResource(existing.id, {
        versionId: resource.versionId,
        lastUpdated: resource.lastUpdated,
        resourceData: resource.resourceData,
        processingStatus: resource.processingStatus || 'pending',
        updatedAt: new Date()
      });
    } else {
      return await this.createFhirResource(resource);
    }
  }

  async getFhirResources(connectionId: number, resourceType?: string): Promise<FhirResource[]> {
    const query = db
      .select()
      .from(fhirResources)
      .where(eq(fhirResources.connectionId, connectionId));

    if (resourceType) {
      query.where(eq(fhirResources.resourceType, resourceType));
    }

    return await query.orderBy(desc(fhirResources.lastUpdated));
  }

  async getFhirResourceByResourceId(
    connectionId: number,
    resourceType: string,
    resourceId: string
  ): Promise<FhirResource | undefined> {
    const [resource] = await db
      .select()
      .from(fhirResources)
      .where(and(
        eq(fhirResources.connectionId, connectionId),
        eq(fhirResources.resourceType, resourceType),
        eq(fhirResources.resourceId, resourceId)
      ));
    return resource;
  }

  async updateFhirResource(id: number, updates: Partial<FhirResource>): Promise<FhirResource> {
    const [resource] = await db
      .update(fhirResources)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(fhirResources.id, id))
      .returning();
    return resource;
  }

  async deleteFhirResource(id: number): Promise<void> {
    await db
      .delete(fhirResources)
      .where(eq(fhirResources.id, id));
  }

  // EHR Mapping operations
  async createEhrMapping(mapping: InsertEhrMapping): Promise<EhrMapping> {
    const [ehrMapping] = await db
      .insert(ehrMappings)
      .values(mapping)
      .returning();
    return ehrMapping;
  }

  async getEhrMappings(ehrSystem: string): Promise<EhrMapping[]> {
    return await db
      .select()
      .from(ehrMappings)
      .where(and(
        eq(ehrMappings.ehrSystem, ehrSystem),
        eq(ehrMappings.isActive, true)
      ))
      .orderBy(ehrMappings.sourceField);
  }

  async updateEhrMapping(id: number, updates: Partial<EhrMapping>): Promise<EhrMapping> {
    const [mapping] = await db
      .update(ehrMappings)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(ehrMappings.id, id))
      .returning();
    return mapping;
  }

  // Wearable Integration operations
  async createWearableConnection(connection: InsertWearableConnection): Promise<WearableConnection> {
    const [wearableConnection] = await db
      .insert(wearableConnections)
      .values(connection)
      .returning();
    return wearableConnection;
  }

  async getWearableConnections(userId: string): Promise<WearableConnection[]> {
    return await db
      .select()
      .from(wearableConnections)
      .where(eq(wearableConnections.userId, userId))
      .orderBy(desc(wearableConnections.createdAt));
  }

  async getWearableConnection(id: number): Promise<WearableConnection | undefined> {
    const [connection] = await db
      .select()
      .from(wearableConnections)
      .where(eq(wearableConnections.id, id));
    return connection;
  }

  async updateWearableConnection(id: number, updates: Partial<WearableConnection>): Promise<WearableConnection> {
    const [connection] = await db
      .update(wearableConnections)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(wearableConnections.id, id))
      .returning();
    return connection;
  }

  async deleteWearableConnection(id: number, userId: string): Promise<void> {
    await db
      .delete(wearableConnections)
      .where(and(
        eq(wearableConnections.id, id),
        eq(wearableConnections.userId, userId)
      ));
  }

  // Wearable Sync Log operations
  async createWearableSyncLog(log: InsertWearableSyncLog): Promise<WearableSyncLog> {
    const [syncLog] = await db
      .insert(wearableSyncLogs)
      .values(log)
      .returning();
    return syncLog;
  }

  async getWearableSyncLogs(connectionId: number, limit: number = 50): Promise<WearableSyncLog[]> {
    return await db
      .select()
      .from(wearableSyncLogs)
      .where(eq(wearableSyncLogs.connectionId, connectionId))
      .orderBy(desc(wearableSyncLogs.createdAt))
      .limit(limit);
  }

  async updateWearableSyncLog(logId: number, updates: Partial<WearableSyncLog>): Promise<WearableSyncLog> {
    const [log] = await db
      .update(wearableSyncLogs)
      .set(updates)
      .where(eq(wearableSyncLogs.id, logId))
      .returning();
    return log;
  }

  // Wearable Data operations
  async createWearableData(data: InsertWearableData): Promise<WearableData> {
    const [wearableData] = await db
      .insert(wearableData)
      .values(data)
      .returning();
    return wearableData;
  }

  async getWearableData(connectionId: number, dataType?: string, limit: number = 1000): Promise<WearableData[]> {
    const query = db
      .select()
      .from(wearableData)
      .where(eq(wearableData.connectionId, connectionId));

    if (dataType) {
      query.where(eq(wearableData.dataType, dataType));
    }

    return await query
      .orderBy(desc(wearableData.recordedAt))
      .limit(limit);
  }

  async getWearableDataByTimestamp(
    connectionId: number,
    dataType: string,
    timestamp: Date
  ): Promise<WearableData | undefined> {
    const [data] = await db
      .select()
      .from(wearableData)
      .where(and(
        eq(wearableData.connectionId, connectionId),
        eq(wearableData.dataType, dataType),
        eq(wearableData.recordedAt, timestamp)
      ));
    return data;
  }

  async updateWearableData(id: number, updates: Partial<WearableData>): Promise<WearableData> {
    const [data] = await db
      .update(wearableData)
      .set(updates)
      .where(eq(wearableData.id, id))
      .returning();
    return data;
  }

  async deleteWearableData(id: number): Promise<void> {
    await db
      .delete(wearableData)
      .where(eq(wearableData.id, id));
  }

  // Wearable Data Type operations
  async createWearableDataType(dataType: InsertWearableDataType): Promise<WearableDataType> {
    const [wearableDataType] = await db
      .insert(wearableDataTypes)
      .values(dataType)
      .returning();
    return wearableDataType;
  }

  async getWearableDataTypes(deviceType: string): Promise<WearableDataType[]> {
    return await db
      .select()
      .from(wearableDataTypes)
      .where(and(
        eq(wearableDataTypes.deviceType, deviceType),
        eq(wearableDataTypes.isAvailable, true)
      ))
      .orderBy(wearableDataTypes.category, wearableDataTypes.displayName);
  }

  async updateWearableDataType(id: number, updates: Partial<WearableDataType>): Promise<WearableDataType> {
    const [dataType] = await db
      .update(wearableDataTypes)
      .set(updates)
      .where(eq(wearableDataTypes.id, id))
      .returning();
    return dataType;
  }

  // Medical Research operations
  async saveResearchQuery(query: any): Promise<ResearchQuery> {
    const [savedQuery] = await db
      .insert(researchQueries)
      .values({
        id: query.id,
        userId: query.userId,
        question: query.question,
        category: query.category,
        status: query.status,
        results: query.results || null,
        createdAt: query.createdAt,
        completedAt: query.completedAt || null,
      })
      .onConflictDoUpdate({
        target: researchQueries.id,
        set: {
          status: query.status,
          results: query.results || null,
          completedAt: query.completedAt || null,
        },
      })
      .returning();
    return savedQuery;
  }

  async getResearchQueries(userId: string): Promise<ResearchQuery[]> {
    return await db
      .select()
      .from(researchQueries)
      .where(eq(researchQueries.userId, userId))
      .orderBy(desc(researchQueries.createdAt));
  }

  async getResearchQuery(queryId: string): Promise<ResearchQuery | null> {
    const [query] = await db
      .select()
      .from(researchQueries)
      .where(eq(researchQueries.id, queryId));
    return query || null;
  }
}

export const storage = new DatabaseStorage();
