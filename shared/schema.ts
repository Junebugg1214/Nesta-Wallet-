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
export type MedicalRecord = typeof medicalRecords.$inferSelect;
export type InsertMedicalRecord = z.infer<typeof insertMedicalRecordSchema>;
export type RecordShare = typeof recordShares.$inferSelect;
export type InsertRecordShare = z.infer<typeof insertRecordShareSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;

// Pharmacy and medication types
export type PharmacyConnection = typeof pharmacyConnections.$inferSelect;
export type InsertPharmacyConnection = z.infer<typeof insertPharmacyConnectionSchema>;
export type Medication = typeof medications.$inferSelect;
export type InsertMedication = z.infer<typeof insertMedicationSchema>;
export type MedicationFill = typeof medicationFills.$inferSelect;
export type InsertMedicationFill = z.infer<typeof insertMedicationFillSchema>;
