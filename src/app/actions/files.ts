"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, jobs, projects } from "@/db/schema";
import { assertAdmin } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { signFileToken } from "@/lib/storage";
import { FILE_CATEGORIES, keysOf } from "@/lib/constants";
import { errorMessage, formObject, optDate, optText, optUuid, zodError } from "@/lib/validation";
import type { ActionState } from "@/components/client/forms";

const schema = z.object({
  id: z.string().uuid(),
  category: z.enum(keysOf(FILE_CATEGORIES)),
  documentDate: optDate,
  description: optText,
  clientId: optUuid,
  projectId: optUuid,
  jobId: optUuid,
  visibleToClient: z.string().optional(),
});

export async function updateFile(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const p = schema.safeParse(formObject(fd));
    if (!p.success) return zodError(p.error);
    const d = p.data;
    let { clientId, projectId } = d;
    if (d.jobId) {
      const [j] = await db.select().from(jobs).where(eq(jobs.id, d.jobId));
      if (!j) return { error: "Trabajo inexistente" };
      clientId = j.clientId;
      projectId = projectId ?? j.projectId;
    }
    if (projectId) {
      const [pr] = await db.select().from(projects).where(eq(projects.id, projectId));
      if (!pr || (clientId && pr.clientId !== clientId)) return { error: "El proyecto no corresponde al cliente" };
      clientId = pr.clientId;
    }
    const [before] = await db.select().from(files).where(eq(files.id, d.id));
    await db
      .update(files)
      .set({ category: d.category, documentDate: d.documentDate, description: d.description, clientId, projectId, jobId: d.jobId, visibleToClient: d.visibleToClient === "on", updatedAt: new Date() })
      .where(eq(files.id, d.id));
    await logActivity(u, "editar", "archivo", d.id, `Editó datos de ${before?.originalName}`, {
      antes: { category: before?.category, jobId: before?.jobId, clientId: before?.clientId, documentDate: before?.documentDate },
      despues: { category: d.category, jobId: d.jobId, clientId, documentDate: d.documentDate },
    });
    revalidatePath("/archivo");
    if (d.jobId) revalidatePath(`/produccion/${d.jobId}`);
    return { ok: true, message: "Datos del archivo actualizados" };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function deleteFile(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const [f] = await db.update(files).set({ deletedAt: new Date() }).where(eq(files.id, id)).returning();
    await logActivity(u, "eliminar", "archivo", id, `Envió a la papelera ${f?.originalName}`);
    revalidatePath("/archivo");
    if (f?.jobId) revalidatePath(`/produccion/${f.jobId}`);
    return { ok: true };
  } catch (e) {
    return errorMessage(e);
  }
}

/** Genera un enlace temporal firmado para compartir el archivo sin iniciar sesión */
export async function createShareLink(fileId: string, hours: number): Promise<{ url?: string; error?: string }> {
  try {
    const u = await assertAdmin();
    const h = Math.min(Math.max(1, Math.round(hours)), 24 * 30);
    const exp = Date.now() + h * 3600000;
    const token = signFileToken(z.string().uuid().parse(fileId), exp);
    const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
    await logActivity(u, "compartir", "archivo", fileId, `Generó enlace temporal (${h} h)`);
    return { url: `${base}/api/files/${fileId}?token=${encodeURIComponent(token)}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Error" };
  }
}
