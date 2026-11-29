"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { clients, jobs, projects } from "@/db/schema";
import { assertAdmin } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkbox, errorMessage, formObject, optText, optUrl, reqText, zodError } from "@/lib/validation";
import type { ActionState } from "@/components/client/forms";

const clientSchema = z.object({
  name: reqText("El nombre del cliente es obligatorio"),
  tradeName: optText,
  contactName: optText,
  phone: optText,
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null))
    .refine((v) => v === null || z.string().email().safeParse(v).success, "Correo inválido"),
  notes: optText,
  portalCanApprove: checkbox,
  portalCanComment: checkbox,
});

export async function saveClient(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = fd.get("id")?.toString() || null;
    const p = clientSchema.safeParse(formObject(fd));
    if (!p.success) return zodError(p.error);
    let clientId = id;
    if (id) {
      await db.update(clients).set({ ...p.data, updatedAt: new Date() }).where(eq(clients.id, id));
      await logActivity(u, "editar", "cliente", id, `Editó el cliente ${p.data.name}`, p.data);
    } else {
      const [c] = await db.insert(clients).values(p.data).returning({ id: clients.id });
      clientId = c.id;
      await logActivity(u, "crear", "cliente", c.id, `Creó el cliente ${p.data.name}`);
    }
    revalidatePath("/clientes");
    redirect(`/clientes/${clientId}`);
  } catch (e) {
    return errorMessage(e);
  }
}

export async function deleteClient(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const [{ value }] = await db.select({ value: count() }).from(jobs).where(and(eq(jobs.clientId, id), isNull(jobs.deletedAt)));
    if (value > 0) return { error: `El cliente tiene ${value} trabajo(s) activos. Envialos a la papelera primero.` };
    const [c] = await db.update(clients).set({ deletedAt: new Date() }).where(eq(clients.id, id)).returning();
    await logActivity(u, "eliminar", "cliente", id, `Envió a la papelera el cliente ${c?.name}`);
    revalidatePath("/clientes");
  } catch (e) {
    return errorMessage(e);
  }
  redirect("/clientes");
}

const projectSchema = z.object({
  clientId: z.string().uuid("Cliente inválido"),
  name: reqText("El nombre del proyecto es obligatorio"),
  platform: optText,
  url: optUrl,
  description: optText,
  active: checkbox,
});

export async function saveProject(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = fd.get("id")?.toString() || null;
    const p = projectSchema.safeParse(formObject(fd));
    if (!p.success) return zodError(p.error);
    if (id) {
      await db.update(projects).set({ ...p.data, updatedAt: new Date() }).where(eq(projects.id, id));
      await logActivity(u, "editar", "proyecto", id, `Editó el proyecto ${p.data.name}`, p.data);
    } else {
      const [pr] = await db.insert(projects).values(p.data).returning({ id: projects.id });
      await logActivity(u, "crear", "proyecto", pr.id, `Creó el proyecto ${p.data.name}`);
    }
    revalidatePath(`/clientes/${p.data.clientId}`);
    return { ok: true, message: "Proyecto guardado" };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function deleteProject(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const [{ value }] = await db.select({ value: count() }).from(jobs).where(and(eq(jobs.projectId, id), isNull(jobs.deletedAt)));
    if (value > 0) return { error: `El proyecto tiene ${value} trabajo(s). Envialos a la papelera o desactivá el proyecto.` };
    const [pr] = await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, id)).returning();
    await logActivity(u, "eliminar", "proyecto", id, `Envió a la papelera el proyecto ${pr?.name}`);
    revalidatePath(`/clientes/${pr?.clientId}`);
    return { ok: true };
  } catch (e) {
    return errorMessage(e);
  }
}
