"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { clients, files, invoices, jobs, payments, projects } from "@/db/schema";
import { assertAdmin } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { deleteObject } from "@/lib/storage";
import { errorMessage } from "@/lib/validation";
import type { ActionState } from "@/components/client/forms";

const TABLES = { cliente: clients, proyecto: projects, trabajo: jobs, archivo: files, factura: invoices, pago: payments } as const;
type Kind = keyof typeof TABLES;

export async function restoreItem(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const kind = z.enum(Object.keys(TABLES) as [Kind, ...Kind[]]).parse(fd.get("kind"));
    const id = z.string().uuid().parse(fd.get("id"));
    const t = TABLES[kind];
    // Al restaurar un trabajo o proyecto, se restaura también su cliente/proyecto si estaba en la papelera
    if (kind === "trabajo") {
      const [j] = await db.select().from(jobs).where(eq(jobs.id, id));
      if (j) {
        await db.update(clients).set({ deletedAt: null }).where(eq(clients.id, j.clientId));
        await db.update(projects).set({ deletedAt: null }).where(eq(projects.id, j.projectId));
      }
    }
    if (kind === "proyecto") {
      const [p] = await db.select().from(projects).where(eq(projects.id, id));
      if (p) await db.update(clients).set({ deletedAt: null }).where(eq(clients.id, p.clientId));
    }
    await db.update(t).set({ deletedAt: null }).where(eq(t.id, id));
    await logActivity(u, "restaurar", "papelera", id, `Restauró ${kind} desde la papelera`);
    revalidatePath("/papelera");
    return { ok: true };
  } catch (e) {
    return errorMessage(e);
  }
}

/** Borrado definitivo: solo para archivos (libera espacio). Los registros con historial se conservan. */
export async function purgeFile(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const [f] = await db.select().from(files).where(eq(files.id, id));
    if (!f?.deletedAt) return { error: "Solo se pueden borrar definitivamente archivos que estén en la papelera" };
    await deleteObject(f.storageKey);
    await db.update(files).set({ status: "pending", storageKey: `borrado:${f.storageKey}`, description: `${f.description ?? ""} [archivo borrado definitivamente]`.trim() }).where(eq(files.id, id));
    await logActivity(u, "borrar_definitivo", "archivo", id, `Borró definitivamente el archivo ${f.originalName}`, { sha256: f.sha256, size: f.sizeBytes });
    revalidatePath("/papelera");
    return { ok: true };
  } catch (e) {
    return errorMessage(e);
  }
}
