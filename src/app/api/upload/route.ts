import { NextResponse, type NextRequest } from "next/server";
import { Readable } from "stream";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, jobEvents, jobs, projects, invoices, payments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { deleteObject, maxUploadBytes, putObject } from "@/lib/storage";
import { checkMagic, extOf, validateFileName } from "@/lib/file-types";
import { FILE_CATEGORIES, keysOf, labelOf } from "@/lib/constants";
import { parseLocalDateTimeAR, todayAR } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 3600;

const uuidOrNull = z
  .string()
  .uuid()
  .nullish()
  .or(z.literal(""))
  .transform((v) => v || null);

const metaSchema = z.object({
  name: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
  category: z.enum(keysOf(FILE_CATEGORIES)).default("otros"),
  documentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .or(z.literal(""))
    .transform((v) => v || null),
  description: z
    .string()
    .max(2000)
    .nullish()
    .transform((v) => v?.trim() || null),
  clientId: uuidOrNull,
  projectId: uuidOrNull,
  jobId: uuidOrNull,
  invoiceId: uuidOrNull,
  paymentId: uuidOrNull,
  eventId: uuidOrNull,
  visibleToClient: z.boolean().default(false),
  addToHistory: z.boolean().default(true),
});

/**
 * Subida de un archivo. Cuerpo = bytes del archivo (stream, sin cargarlo en memoria).
 * Metadatos en el encabezado x-file-meta (JSON en base64 para admitir acentos).
 */
export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  let meta: z.infer<typeof metaSchema>;
  try {
    const raw = Buffer.from(req.headers.get("x-file-meta") ?? "", "base64").toString("utf8");
    meta = metaSchema.parse(JSON.parse(raw));
  } catch {
    return NextResponse.json({ error: "Metadatos del archivo inválidos" }, { status: 400 });
  }
  const v = validateFileName(meta.name);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 415 });
  if (meta.size > maxUploadBytes()) return NextResponse.json({ error: "El archivo supera el tamaño máximo permitido" }, { status: 413 });
  if (!req.body) return NextResponse.json({ error: "Archivo vacío" }, { status: 400 });

  // Completar y verificar coherencia de las asociaciones (trabajo → proyecto → cliente)
  if (meta.jobId) {
    const [j] = await db.select({ clientId: jobs.clientId, projectId: jobs.projectId }).from(jobs).where(eq(jobs.id, meta.jobId));
    if (!j) return NextResponse.json({ error: "El trabajo no existe" }, { status: 400 });
    if (meta.clientId && meta.clientId !== j.clientId) return NextResponse.json({ error: "El trabajo no pertenece al cliente elegido" }, { status: 400 });
    meta.clientId = j.clientId;
    meta.projectId = meta.projectId ?? j.projectId;
  }
  if (meta.projectId) {
    const [p] = await db.select({ clientId: projects.clientId }).from(projects).where(eq(projects.id, meta.projectId));
    if (!p || (meta.clientId && p.clientId !== meta.clientId)) return NextResponse.json({ error: "Proyecto inválido" }, { status: 400 });
    meta.clientId = p.clientId;
  }
  if (meta.invoiceId) {
    const [i] = await db.select({ clientId: invoices.clientId }).from(invoices).where(eq(invoices.id, meta.invoiceId));
    if (!i) return NextResponse.json({ error: "Factura inexistente" }, { status: 400 });
    meta.clientId = meta.clientId ?? i.clientId;
  }
  if (meta.paymentId) {
    const [p] = await db.select({ clientId: payments.clientId }).from(payments).where(eq(payments.id, meta.paymentId));
    if (!p) return NextResponse.json({ error: "Pago inexistente" }, { status: 400 });
    meta.clientId = meta.clientId ?? p.clientId;
  }

  const id = randomUUID();
  const ym = todayAR().slice(0, 7);
  const key = `${meta.clientId ?? "sin-cliente"}/${ym}/${id}.${extOf(meta.name)}`;
  await db.insert(files).values({
    id,
    storageKey: key,
    originalName: meta.name,
    mimeType: v.mime,
    sizeBytes: meta.size,
    status: "pending",
    category: meta.category,
    documentDate: meta.documentDate,
    clientId: meta.clientId,
    projectId: meta.projectId,
    jobId: meta.jobId,
    invoiceId: meta.invoiceId,
    paymentId: meta.paymentId,
    eventId: meta.eventId,
    description: meta.description,
    visibleToClient: meta.visibleToClient,
    uploadedBy: user.id,
  });

  try {
    const body = Readable.fromWeb(req.body as import("stream/web").ReadableStream);
    const r = await putObject(key, body, v.mime);
    if (r.size === 0) throw new Error("El archivo está vacío");
    if (!checkMagic(v.mime, r.head)) throw new Error("El contenido no corresponde a la extensión del archivo");
    const [row] = await db.update(files).set({ status: "ready", sizeBytes: r.size, sha256: r.sha256, updatedAt: new Date() }).where(eq(files.id, id)).returning();

    // Registrar en el historial del trabajo (si no se adjuntó a un acontecimiento existente)
    if (meta.jobId && !meta.eventId && meta.addToHistory) {
      const [ev] = await db
        .insert(jobEvents)
        .values({
          jobId: meta.jobId,
          type: "archivo_adjunto",
          occurredAt: meta.documentDate ? parseLocalDateTimeAR(meta.documentDate) : new Date(),
          description: `${labelOf(FILE_CATEGORIES, meta.category)}: ${meta.name}`,
          notes: meta.description,
          visibleToClient: meta.visibleToClient,
          createdBy: user.id,
        })
        .returning({ id: jobEvents.id });
      await db.update(files).set({ eventId: ev.id }).where(eq(files.id, id));
    }
    await logActivity(user, "subir", "archivo", id, `Subió ${meta.name} (${labelOf(FILE_CATEGORIES, meta.category)})`, { sha256: r.sha256, size: r.size });
    return NextResponse.json({ ok: true, file: row });
  } catch (e) {
    await deleteObject(key).catch(() => {});
    await db.delete(files).where(eq(files.id, id));
    const msg = e instanceof Error ? e.message : "Error al guardar el archivo";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
