"use server";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { clients, sessions, users } from "@/db/schema";
import { assertAdmin, getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { errorMessage, formObject, optUuid, zodError } from "@/lib/validation";
import type { ActionState } from "@/components/client/forms";

const password = z.string().min(10, "La contraseña debe tener al menos 10 caracteres").max(200);

const createSchema = z.object({
  name: z.string().trim().min(2, "Nombre obligatorio"),
  email: z.string().trim().toLowerCase().email("Correo inválido"),
  password,
  role: z.enum(["admin", "client"]),
  clientId: optUuid,
});

export async function createUser(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const p = createSchema.safeParse(formObject(fd));
    if (!p.success) return zodError(p.error);
    const d = p.data;
    if (d.role === "client") {
      if (!d.clientId) return { error: "Elegí el cliente al que pertenece este acceso", fieldErrors: { clientId: "Obligatorio" } };
      const [c] = await db.select().from(clients).where(eq(clients.id, d.clientId));
      if (!c) return { error: "Cliente inexistente" };
    }
    const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, d.email));
    if (exists) return { error: "Ya existe un usuario con ese correo", fieldErrors: { email: "Repetido" } };
    const [nu] = await db
      .insert(users)
      .values({ name: d.name, email: d.email, role: d.role, clientId: d.role === "client" ? d.clientId : null, passwordHash: await bcrypt.hash(d.password, 12) })
      .returning({ id: users.id });
    await logActivity(u, "crear", "usuario", nu.id, `Creó el usuario ${d.email} (${d.role === "admin" ? "administrador" : "cliente"})`);
    revalidatePath("/usuarios");
    return { ok: true, message: "Usuario creado. Compartí la contraseña por un canal seguro." };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function toggleUser(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    if (id === u.id) return { error: "No podés desactivar tu propio usuario" };
    const [t] = await db.select().from(users).where(eq(users.id, id));
    if (!t) return { error: "Usuario inexistente" };
    if (t.role === "admin" && t.active) {
      const admins = await db.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true), ne(users.id, id)));
      if (!admins.length) return { error: "Debe quedar al menos un administrador activo" };
    }
    await db.update(users).set({ active: !t.active }).where(eq(users.id, id));
    if (t.active) await db.delete(sessions).where(eq(sessions.userId, id)); // cierra sus sesiones
    await logActivity(u, t.active ? "desactivar" : "activar", "usuario", id, `${t.active ? "Desactivó" : "Activó"} el usuario ${t.email}`);
    revalidatePath("/usuarios");
    return { ok: true };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function resetPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const pw = password.safeParse(fd.get("password"));
    if (!pw.success) return { error: pw.error.issues[0].message };
    const [t] = await db.update(users).set({ passwordHash: await bcrypt.hash(pw.data, 12) }).where(eq(users.id, id)).returning();
    await db.delete(sessions).where(eq(sessions.userId, id));
    await logActivity(u, "editar", "usuario", id, `Cambió la contraseña de ${t?.email}`);
    return { ok: true, message: "Contraseña actualizada; se cerraron sus sesiones abiertas." };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function changeOwnPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const me = await getCurrentUser();
    if (!me) return { error: "No autenticado" };
    const [row] = await db.select().from(users).where(eq(users.id, me.id));
    if (!(await bcrypt.compare(String(fd.get("current") ?? ""), row.passwordHash))) return { error: "La contraseña actual no es correcta" };
    const pw = password.safeParse(fd.get("password"));
    if (!pw.success) return { error: pw.error.issues[0].message };
    if (pw.data !== fd.get("confirm")) return { error: "Las contraseñas nuevas no coinciden" };
    await db.update(users).set({ passwordHash: await bcrypt.hash(pw.data, 12) }).where(eq(users.id, me.id));
    await logActivity(me, "editar", "usuario", me.id, "Cambió su contraseña");
    return { ok: true, message: "Contraseña actualizada" };
  } catch (e) {
    return errorMessage(e);
  }
}
