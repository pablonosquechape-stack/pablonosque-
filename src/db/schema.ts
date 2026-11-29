import {
  pgTable,
  uuid,
  text,
  timestamp,
  date,
  numeric,
  boolean,
  integer,
  bigint,
  jsonb,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true });
const audit = {
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  deletedAt: ts("deleted_at"), // eliminación lógica (papelera)
};

// ---------- Usuarios y sesiones ----------
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "client"] }).notNull(),
  clientId: uuid("client_id").references(() => clients.id),
  active: boolean("active").notNull().default(true),
  lastLoginAt: ts("last_login_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(), // hash SHA-256 del token de la cookie
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginAttempts = pgTable("login_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  ip: text("ip"),
  success: boolean("success").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

// ---------- Clientes y proyectos ----------
export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  tradeName: text("trade_name"),
  contactName: text("contact_name"),
  phone: text("phone"),
  email: text("email"),
  notes: text("notes"),
  portalCanApprove: boolean("portal_can_approve").notNull().default(false),
  portalCanComment: boolean("portal_can_comment").notNull().default(true),
  ...audit,
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    name: text("name").notNull(),
    platform: text("platform"), // Instagram, YouTube, Redes sociales...
    url: text("url"),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    ...audit,
  },
  (t) => [index("projects_client_idx").on(t.clientId)],
);

// ---------- Producción ----------
export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    title: text("title").notNull(),
    description: text("description"),
    contentType: text("content_type").notNull().default("reel"),
    requestedAt: date("requested_at"),
    scriptReceivedAt: date("script_received_at"),
    scriptSentAt: date("script_sent_at"),
    scriptApprovedAt: date("script_approved_at"),
    editStartedAt: date("edit_started_at"),
    firstDeliveryAt: date("first_delivery_at"),
    correctionsRequestedAt: date("corrections_requested_at"),
    finalApprovalAt: date("final_approval_at"),
    finalDeliveryAt: date("final_delivery_at"),
    publishedAt: date("published_at"),
    dueDate: date("due_date"), // fecha comprometida de entrega
    price: numeric("price", { precision: 14, scale: 2 }).notNull().default("0"),
    currency: text("currency", { enum: ["ARS", "USD"] }).notNull().default("ARS"),
    productionStatus: text("production_status").notNull().default("solicitado"),
    productionStatusSince: ts("production_status_since").notNull().defaultNow(),
    approvalStatus: text("approval_status").notNull().default("sin_enviar"),
    approvalStatusSince: ts("approval_status_since").notNull().defaultNow(),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id),
    ...audit,
  },
  (t) => [
    uniqueIndex("jobs_code_uidx").on(t.code),
    index("jobs_client_idx").on(t.clientId),
    index("jobs_project_idx").on(t.projectId),
  ],
);

// Historial cronológico (solo se agregan registros; nunca se edita ni borra)
export const jobEvents = pgTable(
  "job_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id),
    type: text("type").notNull(),
    occurredAt: ts("occurred_at").notNull(),
    description: text("description").notNull(),
    externalUrl: text("external_url"),
    notes: text("notes"),
    data: jsonb("data"), // detalle (estado anterior/nuevo, etc.)
    visibleToClient: boolean("visible_to_client").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("job_events_job_idx").on(t.jobId)],
);

// ---------- Finanzas ----------
export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: text("number").notNull(),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date"),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: text("currency", { enum: ["ARS", "USD"] }).notNull().default("ARS"),
    issuerName: text("issuer_name"),
    issuerCuit: text("issuer_cuit"),
    cancelled: boolean("cancelled").notNull().default(false),
    cancelledReason: text("cancelled_reason"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id),
    ...audit,
  },
  (t) => [index("invoices_client_idx").on(t.clientId)],
);

// Una factura puede cubrir varios trabajos
export const invoiceJobs = pgTable(
  "invoice_jobs",
  {
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id),
    amount: numeric("amount", { precision: 14, scale: 2 }), // porción de la factura para ese trabajo
  },
  (t) => [primaryKey({ columns: [t.invoiceId, t.jobId] })],
);

// Pagos confirmados por el usuario. Un trabajo puede tener varios pagos.
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    invoiceId: uuid("invoice_id").references(() => invoices.id),
    jobId: uuid("job_id").references(() => jobs.id),
    paidAt: date("paid_at").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: text("currency", { enum: ["ARS", "USD"] }).notNull().default("ARS"),
    method: text("method").notNull().default("transferencia"),
    reference: text("reference"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id),
    ...audit,
  },
  (t) => [index("payments_invoice_idx").on(t.invoiceId), index("payments_job_idx").on(t.jobId)],
);

// ---------- Archivo documental ----------
export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storageKey: text("storage_key").notNull(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    sha256: text("sha256"),
    status: text("status", { enum: ["pending", "ready"] }).notNull().default("pending"),
    category: text("category").notNull().default("otros"),
    documentDate: date("document_date"),
    clientId: uuid("client_id").references(() => clients.id),
    projectId: uuid("project_id").references(() => projects.id),
    jobId: uuid("job_id").references(() => jobs.id),
    invoiceId: uuid("invoice_id").references(() => invoices.id),
    paymentId: uuid("payment_id").references(() => payments.id),
    eventId: uuid("event_id").references(() => jobEvents.id),
    description: text("description"),
    visibleToClient: boolean("visible_to_client").notNull().default(false),
    ocrData: jsonb("ocr_data"),
    uploadedBy: uuid("uploaded_by").references(() => users.id),
    ...audit,
  },
  (t) => [
    index("files_client_idx").on(t.clientId),
    index("files_job_idx").on(t.jobId),
    index("files_invoice_idx").on(t.invoiceId),
  ],
);

// ---------- Portal del cliente ----------
export const comments = pgTable("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id")
    .notNull()
    .references(() => jobs.id),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  kind: text("kind", { enum: ["comentario", "aprobacion", "correcciones"] })
    .notNull()
    .default("comentario"),
  body: text("body").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

// ---------- Auditoría ----------
export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id),
    userName: text("user_name"),
    action: text("action").notNull(), // crear, editar, eliminar, restaurar, login...
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    summary: text("summary"),
    details: jsonb("details"),
    ip: text("ip"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("activity_entity_idx").on(t.entity, t.entityId)],
);

export const counters = pgTable("counters", {
  name: text("name").primaryKey(),
  value: integer("value").notNull().default(0),
});

export type User = typeof users.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type JobEvent = typeof jobEvents.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type FileRow = typeof files.$inferSelect;
