"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { jobEvents, jobs, projects, type Job } from "@/db/schema";
import { assertAdmin } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { nextJobCode, recordDateEvents, recordStatusEvents, STATUS_DATE } from "@/lib/jobs";
import { APPROVAL_STATUSES, CONTENT_TYPES, EVENT_TYPES, PRODUCTION_STATUSES, keysOf } from "@/lib/constants";
import { amount, currency, errorMessage, formObject, optDate, optText, optUrl, reqText, zodError } from "@/lib/validation";
import { parseLocalDateTimeAR, todayAR } from "@/lib/utils";
import type { ActionState } from "@/components/client/forms";

const jobSchema = z.object({
  clientId: z.string().uuid("Elegí un cliente"),
  projectId: z.string().uuid("Elegí un proyecto"),
  title: reqText("El nombre del video es obligatorio"),
  description: optText,
  contentType: z.enum(keysOf(CONTENT_TYPES)),
  requestedAt: optDate,
  scriptReceivedAt: optDate,
  scriptSentAt: optDate,
  scriptApprovedAt: optDate,
  editStartedAt: optDate,
  firstDeliveryAt: optDate,
  correctionsRequestedAt: optDate,
  finalApprovalAt: optDate,
  finalDeliveryAt: optDate,
  publishedAt: optDate,
  dueDate: optDate,
  price: amount("Precio inválido"),
  currency,
  productionStatus: z.enum(keysOf(PRODUCTION_STATUSES)),
  approvalStatus: z.enum(keysOf(APPROVAL_STATUSES)),
  notes: optText,
});

export async function saveJob(_: ActionState, fd: FormData): Promise<ActionState> {
  let jobId: string | null = fd.get("id")?.toString() || null;
  try {
    const u = await assertAdmin();
    const p = jobSchema.safeParse(formObject(fd));
    if (!p.success) return zodError(p.error);
    const data = p.data;
    const [proj] = await db.select().from(projects).where(and(eq(projects.id, data.projectId), eq(projects.clientId, data.clientId)));
    if (!proj) return { error: "El proyecto no pertenece al cliente seleccionado", fieldErrors: { projectId: "Proyecto inválido" } };

    await db.transaction(async (tx) => {
      if (jobId) {
        const [before] = await tx.select().from(jobs).where(eq(jobs.id, jobId)).for("update");
        if (!before) throw new Error("El trabajo no existe");
        const changes: Partial<Job> = { ...data, updatedAt: new Date() };
        if (data.productionStatus !== before.productionStatus) changes.productionStatusSince = new Date();
        if (data.approvalStatus !== before.approvalStatus) changes.approvalStatusSince = new Date();
        await tx.update(jobs).set(changes).where(eq(jobs.id, jobId));
        await recordStatusEvents(tx, jobId, before, data, u);
        await recordDateEvents(tx, jobId, before, data, u);
        const changed = Object.keys(data).filter((k) => String(before[k as keyof Job] ?? "") !== String(data[k as keyof typeof data] ?? ""));
        await logActivity(u, "editar", "trabajo", jobId, `Editó ${before.code} (${changed.join(", ") || "sin cambios"})`, {
          antes: Object.fromEntries(changed.map((k) => [k, before[k as keyof Job]])),
          despues: Object.fromEntries(changed.map((k) => [k, data[k as keyof typeof data]])),
        });
      } else {
        const values = { ...data, requestedAt: data.requestedAt ?? todayAR() };
        const code = await nextJobCode(tx, values.requestedAt.slice(0, 4));
        const [j] = await tx.insert(jobs).values({ ...values, code, createdBy: u.id }).returning();
        jobId = j.id;
        await recordStatusEvents(tx, j.id, null, values, u);
        await recordDateEvents(tx, j.id, null, values, u);
        await logActivity(u, "crear", "trabajo", j.id, `Creó el trabajo ${code} — ${data.title}`);
      }
    });
    revalidatePath("/produccion");
  } catch (e) {
    return errorMessage(e);
  }
  redirect(`/produccion/${jobId}`);
}

/** Cambio rápido de estados (ficha y tablero Kanban). Completa fechas vacías y registra historial. */
export async function changeJobStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const p = z
      .object({
        id: z.string().uuid(),
        productionStatus: z.enum(keysOf(PRODUCTION_STATUSES)).optional(),
        approvalStatus: z.enum(keysOf(APPROVAL_STATUSES)).optional(),
        note: optText,
        autoDate: z.string().optional(),
      })
      .safeParse(formObject(fd));
    if (!p.success) return zodError(p.error);
    const { id, productionStatus, approvalStatus, note } = p.data;
    const autoDate = p.data.autoDate !== "off";
    await db.transaction(async (tx) => {
      const [before] = await tx.select().from(jobs).where(eq(jobs.id, id)).for("update");
      if (!before) throw new Error("El trabajo no existe");
      const changes: Partial<Job> = { updatedAt: new Date() };
      if (productionStatus && productionStatus !== before.productionStatus) {
        changes.productionStatus = productionStatus;
        changes.productionStatusSince = new Date();
        const df = STATUS_DATE[productionStatus];
        if (autoDate && df && !before[df]) (changes as Record<string, unknown>)[df] = todayAR();
      }
      if (approvalStatus && approvalStatus !== before.approvalStatus) {
        changes.approvalStatus = approvalStatus;
        changes.approvalStatusSince = new Date();
      }
      if (!changes.productionStatus && !changes.approvalStatus && !note) return;
      await tx.update(jobs).set(changes).where(eq(jobs.id, id));
      await recordStatusEvents(tx, id, before, changes, u, note);
      await recordDateEvents(tx, id, before, { ...before, ...changes }, u);
      if (!changes.productionStatus && !changes.approvalStatus && note)
        await tx.insert(jobEvents).values({ jobId: id, type: "nota",
        visibleToClient: false, occurredAt: new Date(), description: note, createdBy: u.id });
      await logActivity(u, "estado", "trabajo", id, `Cambió estado de ${before.code}`, { productionStatus, approvalStatus });
    });
    revalidatePath("/produccion");
    revalidatePath(`/produccion/${id}`);
    return { ok: true, message: "Estado actualizado" };
  } catch (e) {
    return errorMessage(e);
  }
}

const eventSchema = z.object({
  jobId: z.string().uuid(),
  type: z.enum(keysOf(EVENT_TYPES)),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, "Fecha y hora inválidas"),
  description: reqText("La descripción es obligatoria"),
  externalUrl: optUrl,
  notes: optText,
  visibleToClient: z.string().optional(),
});

/** Agrega un acontecimiento al historial. Devuelve el id para asociarle archivos. */
export async function addJobEvent(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const p = eventSchema.safeParse(formObject(fd));
    if (!p.success) return zodError(p.error);
    const { occurredAt, visibleToClient, ...rest } = p.data;
    const [ev] = await db
      .insert(jobEvents)
      .values({ ...rest, occurredAt: parseLocalDateTimeAR(occurredAt), visibleToClient: visibleToClient === "on", createdBy: u.id })
      .returning({ id: jobEvents.id });
    await logActivity(u, "crear", "historial", ev.id, `Agregó hito "${rest.description}"`, { jobId: rest.jobId });
    revalidatePath(`/produccion/${rest.jobId}`);
    return { ok: true, message: "Acontecimiento registrado", id: ev.id };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function deleteJob(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const [j] = await db.update(jobs).set({ deletedAt: new Date() }).where(eq(jobs.id, id)).returning();
    await logActivity(u, "eliminar", "trabajo", id, `Envió a la papelera ${j?.code} — ${j?.title}`);
    revalidatePath("/produccion");
  } catch (e) {
    return errorMessage(e);
  }
  redirect("/produccion");
}
