import "server-only";
import { sql } from "drizzle-orm";
import type { db as DBType } from "@/db";
import { counters, jobEvents, type Job } from "@/db/schema";
import { JOB_DATE_FIELDS, PRODUCTION_STATUSES, APPROVAL_STATUSES, labelOf, type JobDateField } from "./constants";
import { fmtDate, parseLocalDateTimeAR } from "./utils";
import type { SessionUser } from "./auth";

type Tx = Parameters<Parameters<typeof DBType.transaction>[0]>[0];

/** Código correlativo por año: AV-2026-0001 (atómico, sin duplicados) */
export async function nextJobCode(tx: Tx, year: string) {
  const name = `job-${year}`;
  const [row] = await tx
    .insert(counters)
    .values({ name, value: 1 })
    .onConflictDoUpdate({ target: counters.name, set: { value: sql`${counters.value} + 1` } })
    .returning({ value: counters.value });
  return `AV-${year}-${String(row.value).padStart(4, "0")}`;
}

/** Estado de producción → fecha de la ficha que se completa automáticamente (si está vacía) */
export const STATUS_DATE: Partial<Record<string, JobDateField>> = {
  guion_recibido: "scriptReceivedAt",
  guion_enviado: "scriptSentAt",
  aprobado_edicion: "scriptApprovedAt",
  en_edicion: "editStartedAt",
  primera_version: "firstDeliveryAt",
  esperando_correcciones: "correctionsRequestedAt",
  aprobado_definitivo: "finalApprovalAt",
  entregado: "finalDeliveryAt",
};

/** Agrega hitos al historial cuando se cargan o corrigen fechas de la ficha. Nunca borra. */
export async function recordDateEvents(tx: Tx, jobId: string, before: Partial<Job> | null, after: Partial<Job>, user: SessionUser) {
  for (const f of JOB_DATE_FIELDS) {
    const prev = (before?.[f.field] as string | null | undefined) ?? null;
    const next = (after[f.field] as string | null | undefined) ?? null;
    if (prev === next) continue;
    if (next && !prev) {
      await tx.insert(jobEvents).values({
        jobId,
        type: f.event,
        occurredAt: parseLocalDateTimeAR(next),
        description: `${f.label}: ${fmtDate(next)}`,
        data: { field: f.field, value: next },
        createdBy: user.id,
      });
    } else {
      await tx.insert(jobEvents).values({
        jobId,
        type: "nota",
        visibleToClient: false,
        occurredAt: new Date(),
        description: next
          ? `Se corrigió la fecha "${f.label}": ${fmtDate(prev)} → ${fmtDate(next)}`
          : `Se quitó la fecha "${f.label}" (antes ${fmtDate(prev)})`,
        data: { field: f.field, from: prev, to: next },
        createdBy: user.id,
      });
    }
  }
}

export async function recordStatusEvents(tx: Tx, jobId: string, before: Partial<Job> | null, after: Partial<Job>, user: SessionUser, note?: string | null) {
  if (after.productionStatus && after.productionStatus !== before?.productionStatus) {
    await tx.insert(jobEvents).values({
      jobId,
      type: "cambio_estado",
      occurredAt: new Date(),
      description: before
        ? `Producción: ${labelOf(PRODUCTION_STATUSES, before.productionStatus)} → ${labelOf(PRODUCTION_STATUSES, after.productionStatus)}`
        : `Estado inicial de producción: ${labelOf(PRODUCTION_STATUSES, after.productionStatus)}`,
      notes: note ?? null,
      data: { from: before?.productionStatus ?? null, to: after.productionStatus },
      createdBy: user.id,
    });
  }
  if (after.approvalStatus && after.approvalStatus !== before?.approvalStatus && before) {
    await tx.insert(jobEvents).values({
      jobId,
      type: "cambio_aprobacion",
      occurredAt: new Date(),
      description: `Aprobación: ${labelOf(APPROVAL_STATUSES, before.approvalStatus)} → ${labelOf(APPROVAL_STATUSES, after.approvalStatus)}`,
      notes: note ?? null,
      data: { from: before.approvalStatus, to: after.approvalStatus },
      createdBy: user.id,
    });
  }
}
