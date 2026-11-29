"use server";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { clients, comments, jobEvents, jobs } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { errorMessage } from "@/lib/validation";
import type { ActionState } from "@/components/client/forms";

const schema = z.object({
  jobId: z.string().uuid(),
  kind: z.enum(["comentario", "aprobacion", "correcciones"]),
  body: z.string().trim().max(3000),
});

/** Comentarios y aprobaciones del cliente desde su portal (solo sobre sus propios trabajos). */
export async function clientFeedback(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await getCurrentUser();
    if (!u || u.role !== "client" || !u.clientId) return { error: "No autorizado" };
    const p = schema.safeParse({ jobId: fd.get("jobId"), kind: fd.get("kind"), body: fd.get("body") ?? "" });
    if (!p.success) return { error: "Datos inválidos" };
    const { jobId, kind, body } = p.data;
    const [job] = await db.select().from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.clientId, u.clientId), isNull(jobs.deletedAt)));
    if (!job) return { error: "Trabajo no encontrado" };
    const [client] = await db.select().from(clients).where(eq(clients.id, u.clientId));
    if (kind === "comentario" && !client.portalCanComment) return { error: "Los comentarios no están habilitados" };
    if (kind !== "comentario" && !client.portalCanApprove) return { error: "Las aprobaciones desde el portal no están habilitadas" };
    if (kind === "comentario" && !body) return { error: "Escribí un comentario" };
    if (kind === "correcciones" && !body) return { error: "Describí las correcciones que necesitás" };

    await db.transaction(async (tx) => {
      await tx.insert(comments).values({ jobId, userId: u.id, kind, body: body || "Aprobado" });
      if (kind === "comentario") {
        await tx.insert(jobEvents).values({ jobId, type: "comentario_cliente", occurredAt: new Date(), description: `Comentario de ${u.name}`, notes: body, createdBy: u.id });
      } else {
        const to = kind === "aprobacion" ? "aprobado" : "correcciones_solicitadas";
        await tx.update(jobs).set({ approvalStatus: to, approvalStatusSince: new Date(), updatedAt: new Date() }).where(eq(jobs.id, jobId));
        await tx.insert(jobEvents).values({
          jobId,
          type: kind === "aprobacion" ? "aprobacion_cliente" : "correcciones",
          occurredAt: new Date(),
          description: kind === "aprobacion" ? `${u.name} aprobó el trabajo desde el portal` : `${u.name} solicitó correcciones desde el portal`,
          notes: body || null,
          data: { from: job.approvalStatus, to, via: "portal" },
          createdBy: u.id,
        });
      }
    });
    await logActivity(u, kind, "trabajo", jobId, `Cliente: ${kind} en ${job.code}`, { body });
    revalidatePath(`/portal/trabajos/${jobId}`);
    return { ok: true, message: kind === "aprobacion" ? "¡Gracias! La aprobación quedó registrada." : kind === "correcciones" ? "Pedido de correcciones enviado." : "Comentario enviado." };
  } catch (e) {
    return errorMessage(e);
  }
}
