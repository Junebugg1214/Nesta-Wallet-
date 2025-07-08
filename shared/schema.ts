import {
  pgTable,
  text,
  varchar,
  timestamp,
  jsonb,
  index,
  serial,
  boolean,
  integer,
  decimal,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

// Session storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const users = pgTable("users", {
  id: varchar("id").primaryKey().notNull(),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: varchar("role").notNull().default("patient"), // patient, provider
  isDemoUser: boolean("is_demo_user").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const medicalRecords = pgTable("medical_records", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  category: varchar("category").notNull(), // lab-results, imaging, prescriptions, etc.
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  fileSize: integer("file_size").notNull(),
  mimeType: varchar("mime_type").notNull(),
  provider: text("provider"),
  recordDate: timestamp("record_date"),
  status: varchar("status").notNull().default("processing"), // processing, verified, error
  aiSummary: text("ai_summary"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const recordShares = pgTable("record_shares", {
  id: serial("id").primaryKey(),
  recordId: integer("record_id").notNull().references(() => medicalRecords.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  providerId: varchar("provider_id").references(() => users.id, { onDelete: "cascade" }),
  accessCode: varchar("access_code", { length: 6 }).notNull().unique(),
  providerName: text("provider_name"),
  providerFacility: text("provider_facility"),
  expiresAt: timestamp("expires_at").notNull(),
  accessedAt: timestamp("accessed_at"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const chatMessages = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role").notNull(), // user, assistant
  content: text("content").notNull(),
  recordIds: text("record_ids").array(), // Array of record IDs referenced in this message
  createdAt: timestamp("created_at").defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  action: varchar("action").notNull(), // upload, share, access, revoke, etc.
  resourceType: varchar("resource_type").notNull(), // record, share, etc.
  resourceId: text("resource_id"),
  details: jsonb("details"),
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  medicalRecords: many(medicalRecords),
  recordShares: many(recordShares),
  chatMessages: many(chatMessages),
  auditLogs: many(auditLogs),
}));

export const medicalRecordsRelations = relations(medicalRecords, ({ one, many }) => ({
  user: one(users, {
    fields: [medicalRecords.userId],
    references: [users.id],
  }),
  shares: many(recordShares),
}));

export const recordSharesRelations = relations(recordShares, ({ one }) => ({
  record: one(medicalRecords, {
    fields: [recordShares.recordId],
    references: [medicalRecords.id],
  }),
  user: one(users, {
    fields: [recordShares.userId],
    references: [users.id],
  }),
  provider: one(users, {
    fields: [recordShares.providerId],
    references: [users.id],
  }),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  user: one(users, {
    fields: [chatMessages.userId],
    references: [users.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, {
    fields: [auditLogs.userId],
    references: [users.id],
  }),
}));

// Pharmacy connections and medication tracking
export const pharmacyConnections = pgTable("pharmacy_connections", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id),
  pharmacyId: varchar("pharmacy_id").notNull(), // NCPDP ID or similar
  pharmacyName: varchar("pharmacy_name").notNull(),
  pharmacyAddress: text("pharmacy_address"),
  pharmacyPhone: varchar("pharmacy_phone"),
  pharmacyChain: varchar("pharmacy_chain"), // CVS, Walgreens, etc.
  isActive: boolean("is_active").notNull().default(true),
  connectionType: varchar("connection_type").notNull().default("api"), // api, manual, insurance
  lastSyncAt: timestamp("last_sync_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const medications = pgTable("medications", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id),
  prescriptionId: varchar("prescription_id"), // External prescription ID
  medicationName: varchar("medication_name").notNull(),
  genericName: varchar("generic_name"),
  strength: varchar("strength"), // e.g., "10mg", "5ml"
  dosageForm: varchar("dosage_form"), // tablet, capsule, liquid
  ndc: varchar("ndc"), // National Drug Code
  prescribedBy: varchar("prescribed_by"), // Doctor name
  prescribedDate: timestamp("prescribed_date"),
  quantity: integer("quantity"),
  daysSupply: integer("days_supply"),
  refillsRemaining: integer("refills_remaining"),
  totalRefills: integer("total_refills"),
  instructions: text("instructions"),
  indication: varchar("indication"), // What condition it treats
  status: varchar("status").notNull().default("active"), // active, discontinued, completed
  isControlled: boolean("is_controlled").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const medicationFills = pgTable("medication_fills", {
  id: serial("id").primaryKey(),
  medicationId: integer("medication_id").notNull().references(() => medications.id),
  pharmacyConnectionId: integer("pharmacy_connection_id").notNull().references(() => pharmacyConnections.id),
  fillDate: timestamp("fill_date").notNull(),
  quantityFilled: integer("quantity_filled").notNull(),
  daysSupply: integer("days_supply"),
  copayAmount: varchar("copay_amount"), // Store as string for precision
  insuranceCovered: varchar("insurance_covered"),
  totalCost: varchar("total_cost"),
  rxNumber: varchar("rx_number"), // Pharmacy prescription number
  lotNumber: varchar("lot_number"),
  expirationDate: timestamp("expiration_date"),
  pharmacistName: varchar("pharmacist_name"),
  isPartialFill: boolean("is_partial_fill").notNull().default(false),
  fillMethod: varchar("fill_method").default("in_person"), // in_person, delivery, pickup
  syncedAt: timestamp("synced_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Relations for pharmacy data
export const pharmacyConnectionsRelations = relations(pharmacyConnections, ({ one, many }) => ({
  user: one(users, {
    fields: [pharmacyConnections.userId],
    references: [users.id],
  }),
  fills: many(medicationFills),
}));

export const medicationsRelations = relations(medications, ({ one, many }) => ({
  user: one(users, {
    fields: [medications.userId],
    references: [users.id],
  }),
  fills: many(medicationFills),
}));

export const medicationFillsRelations = relations(medicationFills, ({ one }) => ({
  medication: one(medications, {
    fields: [medicationFills.medicationId],
    references: [medications.id],
  }),
  pharmacy: one(pharmacyConnections, {
    fields: [medicationFills.pharmacyConnectionId],
    references: [pharmacyConnections.id],
  }),
}));

// Insert schemas
export const insertMedicalRecordSchema = createInsertSchema(medicalRecords).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertRecordShareSchema = createInsertSchema(recordShares).omit({
  id: true,
  createdAt: true,
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  createdAt: true,
});

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  createdAt: true,
});

// Types
export const insertPharmacyConnectionSchema = createInsertSchema(pharmacyConnections).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertMedicationSchema = createInsertSchema(medications).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertMedicationFillSchema = createInsertSchema(medicationFills).omit({
  id: true,
  createdAt: true,
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Medical Research tables
export const researchQueries = pgTable("research_queries", {
  id: varchar("id").primaryKey().notNull(),
  userId: varchar("user_id").notNull().references(() => users.id),
  question: text("question").notNull(),
  category: varchar("category").notNull(),
  status: varchar("status").notNull().default("pending"), // pending, completed, failed
  results: jsonb("results"), // Store ResearchResults as JSON
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

export type ResearchQuery = typeof researchQueries.$inferSelect;
export type InsertResearchQuery = typeof researchQueries.$inferInsert;
export type MedicalRecord = typeof medicalRecords.$inferSelect;
export type InsertMedicalRecord = z.infer<typeof insertMedicalRecordSchema>;
export type RecordShare = typeof recordShares.$inferSelect;
export type InsertRecordShare = z.infer<typeof insertRecordShareSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;

// Hospital discharge integration
export const hospitalConnections = pgTable("hospital_connections", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id),
  hospitalId: varchar("hospital_id").notNull(), // NPI or facility ID
  hospitalName: varchar("hospital_name").notNull(),
  hospitalSystem: varchar("hospital_system"), // e.g., "Kaiser Permanente", "Cleveland Clinic"
  address: text("address"),
  phone: varchar("phone"),
  connectionType: varchar("connection_type").notNull(), // "hl7_fhir", "epic_mychart", "cerner", "manual"
  patientMrn: varchar("patient_mrn"), // Medical Record Number at this facility
  accessToken: text("access_token"), // Encrypted token for API access
  refreshToken: text("refresh_token"), // For OAuth refresh
  tokenExpiresAt: timestamp("token_expires_at"),
  lastSyncAt: timestamp("last_sync_at"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const dischargeRecords = pgTable("discharge_records", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id),
  hospitalConnectionId: integer("hospital_connection_id").references(() => hospitalConnections.id),
  admissionDate: timestamp("admission_date").notNull(),
  dischargeDate: timestamp("discharge_date").notNull(),
  stayDuration: integer("stay_duration"), // Length of stay in hours
  hospitalName: varchar("hospital_name").notNull(),
  attendingPhysician: varchar("attending_physician"),
  dischargingPhysician: varchar("discharging_physician"),
  primaryDiagnosis: text("primary_diagnosis"),
  secondaryDiagnoses: text("secondary_diagnoses").array(),
  procedures: text("procedures").array(),
  medications: text("medications").array(),
  dischargeInstructions: text("discharge_instructions"),
  followUpCare: text("follow_up_care"),
  dietInstructions: text("diet_instructions"),
  activityRestrictions: text("activity_restrictions"),
  warningSignsToWatch: text("warning_signs_to_watch"),
  emergencyContacts: jsonb("emergency_contacts"),
  dischargeCondition: varchar("discharge_condition"), // "stable", "improved", "unchanged"
  dischargeDisposition: varchar("discharge_disposition"), // "home", "skilled_nursing", "rehabilitation"
  roomNumber: varchar("room_number"),
  medicalRecordNumber: varchar("medical_record_number"),
  encounterId: varchar("encounter_id"), // Hospital's encounter/visit ID
  documentUrl: varchar("document_url"), // Link to full discharge summary PDF
  documentSize: integer("document_size"),
  isProcessed: boolean("is_processed").default(false),
  processingStatus: varchar("processing_status").default("pending"), // "pending", "processing", "completed", "failed"
  aiAnalysis: text("ai_analysis"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const dischargeRequestTokens = pgTable("discharge_request_tokens", {
  id: serial("id").primaryKey(),
  token: varchar("token").notNull().unique(), // Secure token for discharge link
  userId: varchar("user_id").notNull().references(() => users.id),
  hospitalId: varchar("hospital_id").notNull(),
  patientMrn: varchar("patient_mrn").notNull(),
  requestedAt: timestamp("requested_at").defaultNow(),
  expiresAt: timestamp("expires_at").notNull(),
  isUsed: boolean("is_used").default(false),
  usedAt: timestamp("used_at"),
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
});

// Relations for hospital integration
export const hospitalConnectionsRelations = relations(hospitalConnections, ({ one, many }) => ({
  user: one(users, {
    fields: [hospitalConnections.userId],
    references: [users.id],
  }),
  dischargeRecords: many(dischargeRecords),
}));

export const dischargeRecordsRelations = relations(dischargeRecords, ({ one }) => ({
  user: one(users, {
    fields: [dischargeRecords.userId],
    references: [users.id],
  }),
  hospitalConnection: one(hospitalConnections, {
    fields: [dischargeRecords.hospitalConnectionId],
    references: [hospitalConnections.id],
  }),
}));

export const dischargeRequestTokensRelations = relations(dischargeRequestTokens, ({ one }) => ({
  user: one(users, {
    fields: [dischargeRequestTokens.userId],
    references: [users.id],
  }),
}));

// Insert schemas for hospital integration
export const insertHospitalConnectionSchema = createInsertSchema(hospitalConnections).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDischargeRecordSchema = createInsertSchema(dischargeRecords).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDischargeRequestTokenSchema = createInsertSchema(dischargeRequestTokens).omit({
  id: true,
  requestedAt: true,
});

// Pharmacy and medication types
export type PharmacyConnection = typeof pharmacyConnections.$inferSelect;
export type InsertPharmacyConnection = z.infer<typeof insertPharmacyConnectionSchema>;
export type Medication = typeof medications.$inferSelect;
export type InsertMedication = z.infer<typeof insertMedicationSchema>;
export type MedicationFill = typeof medicationFills.$inferSelect;
export type InsertMedicationFill = z.infer<typeof insertMedicationFillSchema>;

// Hospital integration types
export type HospitalConnection = typeof hospitalConnections.$inferSelect;
export type InsertHospitalConnection = z.infer<typeof insertHospitalConnectionSchema>;
export type DischargeRecord = typeof dischargeRecords.$inferSelect;
export type InsertDischargeRecord = z.infer<typeof insertDischargeRecordSchema>;
export type DischargeRequestToken = typeof dischargeRequestTokens.$inferSelect;
export type InsertDischargeRequestToken = z.infer<typeof insertDischargeRequestTokenSchema>;

// Digital Twin tables
export const digitalTwins = pgTable("digital_twins", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  twinId: varchar("twin_id").notNull().unique(), // UUID for the digital twin
  healthScore: integer("health_score").notNull().default(0),
  modelVersion: varchar("model_version").notNull().default("1.0"),
  lastSync: timestamp("last_sync").defaultNow(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const healthMetrics = pgTable("health_metrics", {
  id: serial("id").primaryKey(),
  twinId: integer("twin_id").notNull().references(() => digitalTwins.id, { onDelete: "cascade" }),
  metricType: varchar("metric_type").notNull(), // blood_pressure, heart_rate, bmi, etc.
  name: varchar("name").notNull(),
  value: integer("value").notNull(),
  unit: varchar("unit").notNull(),
  rangeMin: integer("range_min").notNull(),
  rangeMax: integer("range_max").notNull(),
  trend: varchar("trend").notNull().default("stable"), // improving, stable, declining
  source: varchar("source"), // which record/test this came from
  recordedAt: timestamp("recorded_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const healthPredictions = pgTable("health_predictions", {
  id: serial("id").primaryKey(),
  twinId: integer("twin_id").notNull().references(() => digitalTwins.id, { onDelete: "cascade" }),
  condition: varchar("condition").notNull(),
  riskLevel: varchar("risk_level").notNull(), // low, medium, high
  probability: integer("probability").notNull(), // percentage 0-100
  timeframe: varchar("timeframe").notNull(), // "next 6 months", "within 2 years"
  factors: jsonb("factors").notNull().default('[]'), // array of risk factors
  recommendations: jsonb("recommendations").notNull().default('[]'), // array of recommendations
  confidence: integer("confidence").notNull().default(80), // AI confidence level
  modelUsed: varchar("model_used").notNull().default("gpt-4o"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const twinInsights = pgTable("twin_insights", {
  id: serial("id").primaryKey(),
  twinId: integer("twin_id").notNull().references(() => digitalTwins.id, { onDelete: "cascade" }),
  type: varchar("type").notNull(), // insight, recommendation, alert
  title: varchar("title").notNull(),
  content: text("content").notNull(),
  priority: varchar("priority").notNull().default("medium"), // low, medium, high
  category: varchar("category").notNull(), // lifestyle, medication, screening, etc.
  isActionable: boolean("is_actionable").notNull().default(false),
  sourceData: jsonb("source_data"), // what data this insight is based on
  createdAt: timestamp("created_at").defaultNow(),
});

// Relations for digital twin tables
export const digitalTwinsRelations = relations(digitalTwins, ({ one, many }) => ({
  user: one(users, { fields: [digitalTwins.userId], references: [users.id] }),
  metrics: many(healthMetrics),
  predictions: many(healthPredictions),
  insights: many(twinInsights),
}));

export const healthMetricsRelations = relations(healthMetrics, ({ one }) => ({
  digitalTwin: one(digitalTwins, { fields: [healthMetrics.twinId], references: [digitalTwins.id] }),
}));

export const healthPredictionsRelations = relations(healthPredictions, ({ one }) => ({
  digitalTwin: one(digitalTwins, { fields: [healthPredictions.twinId], references: [digitalTwins.id] }),
}));

export const twinInsightsRelations = relations(twinInsights, ({ one }) => ({
  digitalTwin: one(digitalTwins, { fields: [twinInsights.twinId], references: [digitalTwins.id] }),
}));

// Digital Twin Zod schemas
export const insertDigitalTwinSchema = createInsertSchema(digitalTwins).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertHealthMetricSchema = createInsertSchema(healthMetrics).omit({
  id: true,
  createdAt: true,
});

export const insertHealthPredictionSchema = createInsertSchema(healthPredictions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTwinInsightSchema = createInsertSchema(twinInsights).omit({
  id: true,
  createdAt: true,
});

// Digital Twin Types
export type DigitalTwin = typeof digitalTwins.$inferSelect;
export type InsertDigitalTwin = z.infer<typeof insertDigitalTwinSchema>;
export type HealthMetric = typeof healthMetrics.$inferSelect;
export type InsertHealthMetric = z.infer<typeof insertHealthMetricSchema>;
export type HealthPrediction = typeof healthPredictions.$inferSelect;
export type InsertHealthPrediction = z.infer<typeof insertHealthPredictionSchema>;
export type TwinInsight = typeof twinInsights.$inferSelect;
export type InsertTwinInsight = z.infer<typeof insertTwinInsightSchema>;

// EHR/EMR Integration tables
export const ehrConnections = pgTable("ehr_connections", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  ehrSystem: varchar("ehr_system").notNull(), // epic, cerner, allscripts, athenahealth, etc.
  facilityName: varchar("facility_name").notNull(),
  facilityId: varchar("facility_id"), // External facility identifier
  apiEndpoint: varchar("api_endpoint"),
  clientId: varchar("client_id"),
  encryptedTokens: text("encrypted_tokens"), // Encrypted OAuth tokens
  patientId: varchar("patient_id"), // Patient ID in the EHR system
  mrn: varchar("mrn"), // Medical Record Number
  connectionStatus: varchar("connection_status").notNull().default("pending"), // pending, active, expired, error
  lastSync: timestamp("last_sync"),
  syncEnabled: boolean("sync_enabled").notNull().default(true),
  consentGiven: boolean("consent_given").notNull().default(false),
  consentDate: timestamp("consent_date"),
  errorMessage: text("error_message"),
  metadata: jsonb("metadata").default('{}'), // Additional EHR-specific data
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const ehrSyncLogs = pgTable("ehr_sync_logs", {
  id: serial("id").primaryKey(),
  connectionId: integer("connection_id").notNull().references(() => ehrConnections.id, { onDelete: "cascade" }),
  syncType: varchar("sync_type").notNull(), // full, incremental, manual
  status: varchar("status").notNull(), // success, error, partial
  recordsProcessed: integer("records_processed").default(0),
  recordsAdded: integer("records_added").default(0),
  recordsUpdated: integer("records_updated").default(0),
  errors: jsonb("errors").default('[]'),
  startTime: timestamp("start_time").defaultNow(),
  endTime: timestamp("end_time"),
  duration: integer("duration"), // in milliseconds
  metadata: jsonb("metadata").default('{}'),
  createdAt: timestamp("created_at").defaultNow(),
});

export const fhirResources = pgTable("fhir_resources", {
  id: serial("id").primaryKey(),
  connectionId: integer("connection_id").notNull().references(() => ehrConnections.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  resourceType: varchar("resource_type").notNull(), // Patient, Observation, DiagnosticReport, etc.
  resourceId: varchar("resource_id").notNull(), // FHIR resource ID
  versionId: varchar("version_id"),
  lastUpdated: timestamp("last_updated"),
  resourceData: jsonb("resource_data").notNull(), // Complete FHIR resource
  mappedRecordId: integer("mapped_record_id").references(() => medicalRecords.id),
  processingStatus: varchar("processing_status").notNull().default("pending"), // pending, processed, error
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const ehrMappings = pgTable("ehr_mappings", {
  id: serial("id").primaryKey(),
  ehrSystem: varchar("ehr_system").notNull(),
  sourceField: varchar("source_field").notNull(),
  targetField: varchar("target_field").notNull(),
  mappingType: varchar("mapping_type").notNull(), // direct, transform, conditional
  transformRule: text("transform_rule"), // JSON rule for complex mappings
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// EHR Relations
export const ehrConnectionsRelations = relations(ehrConnections, ({ one, many }) => ({
  user: one(users, { fields: [ehrConnections.userId], references: [users.id] }),
  syncLogs: many(ehrSyncLogs),
  fhirResources: many(fhirResources),
}));

export const ehrSyncLogsRelations = relations(ehrSyncLogs, ({ one }) => ({
  connection: one(ehrConnections, { fields: [ehrSyncLogs.connectionId], references: [ehrConnections.id] }),
}));

export const fhirResourcesRelations = relations(fhirResources, ({ one }) => ({
  connection: one(ehrConnections, { fields: [fhirResources.connectionId], references: [ehrConnections.id] }),
  user: one(users, { fields: [fhirResources.userId], references: [users.id] }),
  medicalRecord: one(medicalRecords, { fields: [fhirResources.mappedRecordId], references: [medicalRecords.id] }),
}));

// EHR Zod schemas
export const insertEhrConnectionSchema = createInsertSchema(ehrConnections).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertEhrSyncLogSchema = createInsertSchema(ehrSyncLogs).omit({
  id: true,
  createdAt: true,
});

export const insertFhirResourceSchema = createInsertSchema(fhirResources).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertEhrMappingSchema = createInsertSchema(ehrMappings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// EHR Types
export type EhrConnection = typeof ehrConnections.$inferSelect;
export type InsertEhrConnection = z.infer<typeof insertEhrConnectionSchema>;
export type EhrSyncLog = typeof ehrSyncLogs.$inferSelect;
export type InsertEhrSyncLog = z.infer<typeof insertEhrSyncLogSchema>;
export type FhirResource = typeof fhirResources.$inferSelect;
export type InsertFhirResource = z.infer<typeof insertFhirResourceSchema>;
export type EhrMapping = typeof ehrMappings.$inferSelect;
export type InsertEhrMapping = z.infer<typeof insertEhrMappingSchema>;

// Wearable Device Integration tables
export const wearableConnections = pgTable("wearable_connections", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  deviceType: varchar("device_type").notNull(), // fitbit, apple_health, garmin, samsung_health, etc.
  deviceModel: varchar("device_model"), // Apple Watch Series 9, Fitbit Charge 5, etc.
  deviceId: varchar("device_id"), // Unique device identifier
  accountEmail: varchar("account_email"), // Associated account email
  encryptedTokens: text("encrypted_tokens"), // Encrypted OAuth tokens
  connectionStatus: varchar("connection_status").notNull().default("pending"), // pending, active, expired, error
  lastSync: timestamp("last_sync"),
  syncEnabled: boolean("sync_enabled").notNull().default(true),
  dataTypes: jsonb("data_types").default('[]'), // Array of enabled data types
  consentGiven: boolean("consent_given").notNull().default(false),
  consentDate: timestamp("consent_date"),
  syncFrequency: varchar("sync_frequency").notNull().default("hourly"), // realtime, hourly, daily
  errorMessage: text("error_message"),
  metadata: jsonb("metadata").default('{}'), // Device-specific settings
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const wearableSyncLogs = pgTable("wearable_sync_logs", {
  id: serial("id").primaryKey(),
  connectionId: integer("connection_id").notNull().references(() => wearableConnections.id, { onDelete: "cascade" }),
  syncType: varchar("sync_type").notNull(), // full, incremental, realtime
  dataType: varchar("data_type").notNull(), // steps, heart_rate, sleep, activities, etc.
  status: varchar("status").notNull(), // success, error, partial
  recordsProcessed: integer("records_processed").default(0),
  recordsAdded: integer("records_added").default(0),
  recordsUpdated: integer("records_updated").default(0),
  dataRange: jsonb("data_range"), // { startDate, endDate }
  errors: jsonb("errors").default('[]'),
  startTime: timestamp("start_time").defaultNow(),
  endTime: timestamp("end_time"),
  duration: integer("duration"), // in milliseconds
  metadata: jsonb("metadata").default('{}'),
  createdAt: timestamp("created_at").defaultNow(),
});

export const wearableData = pgTable("wearable_data", {
  id: serial("id").primaryKey(),
  connectionId: integer("connection_id").notNull().references(() => wearableConnections.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  dataType: varchar("data_type").notNull(), // steps, heart_rate, sleep, weight, etc.
  dataSubtype: varchar("data_subtype"), // resting_hr, active_hr, deep_sleep, etc.
  value: decimal("value"), // Numeric value
  unit: varchar("unit"), // steps, bpm, kg, hours, etc.
  valueText: text("value_text"), // For non-numeric data
  sourceDevice: varchar("source_device"), // Device that captured the data
  recordedAt: timestamp("recorded_at").notNull(), // When data was captured
  receivedAt: timestamp("received_at").defaultNow(), // When we received it
  metadata: jsonb("metadata").default('{}'), // Additional context
  isProcessed: boolean("is_processed").notNull().default(false),
  twinMetricId: integer("twin_metric_id").references(() => healthMetrics.id), // Link to digital twin
  createdAt: timestamp("created_at").defaultNow(),
});

export const wearableDataTypes = pgTable("wearable_data_types", {
  id: serial("id").primaryKey(),
  deviceType: varchar("device_type").notNull(),
  dataType: varchar("data_type").notNull(),
  displayName: varchar("display_name").notNull(),
  unit: varchar("unit"),
  category: varchar("category").notNull(), // fitness, health, sleep, nutrition
  isAvailable: boolean("is_available").notNull().default(true),
  requiresPermission: boolean("requires_permission").notNull().default(true),
  syncFrequency: varchar("sync_frequency").notNull().default("hourly"),
  description: text("description"),
  metadata: jsonb("metadata").default('{}'),
  createdAt: timestamp("created_at").defaultNow(),
});

// Wearable Relations
export const wearableConnectionsRelations = relations(wearableConnections, ({ one, many }) => ({
  user: one(users, { fields: [wearableConnections.userId], references: [users.id] }),
  syncLogs: many(wearableSyncLogs),
  data: many(wearableData),
}));

export const wearableSyncLogsRelations = relations(wearableSyncLogs, ({ one }) => ({
  connection: one(wearableConnections, { fields: [wearableSyncLogs.connectionId], references: [wearableConnections.id] }),
}));

export const wearableDataRelations = relations(wearableData, ({ one }) => ({
  connection: one(wearableConnections, { fields: [wearableData.connectionId], references: [wearableConnections.id] }),
  user: one(users, { fields: [wearableData.userId], references: [users.id] }),
  twinMetric: one(healthMetrics, { fields: [wearableData.twinMetricId], references: [healthMetrics.id] }),
}));

// Wearable Zod schemas
export const insertWearableConnectionSchema = createInsertSchema(wearableConnections).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertWearableSyncLogSchema = createInsertSchema(wearableSyncLogs).omit({
  id: true,
  createdAt: true,
});

export const insertWearableDataSchema = createInsertSchema(wearableData).omit({
  id: true,
  createdAt: true,
});

export const insertWearableDataTypeSchema = createInsertSchema(wearableDataTypes).omit({
  id: true,
  createdAt: true,
});

// Wearable Types
export type WearableConnection = typeof wearableConnections.$inferSelect;
export type InsertWearableConnection = z.infer<typeof insertWearableConnectionSchema>;
export type WearableSyncLog = typeof wearableSyncLogs.$inferSelect;
export type InsertWearableSyncLog = z.infer<typeof insertWearableSyncLogSchema>;
export type WearableData = typeof wearableData.$inferSelect;
export type InsertWearableData = z.infer<typeof insertWearableDataSchema>;
export type WearableDataType = typeof wearableDataTypes.$inferSelect;
export type InsertWearableDataType = z.infer<typeof insertWearableDataTypeSchema>;
