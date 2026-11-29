"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import { and, eq, gt, count } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { loginAttempts, users } from "@/db/schema";
import { clientIp, createSession, destroySession, getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import type { ActionState } from "@/components/client/forms";

const schema = z.object({ email: z.string().trim().toLowerCase().email("Correo inválido"), password: z.string().min(1, "Ingresá la contraseña") });

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = schema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password } = parsed.data;
  const ip = clientIp(await headers());

  // Límite de intentos: 8 fallidos en 15 minutos por correo
  const [{ value: fails }] = await db
    .select({ value: count() })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.email, email), eq(loginAttempts.success, false), gt(loginAttempts.createdAt, new Date(Date.now() - 15 * 60000))));
  if (fails >= 8) return { error: "Demasiados intentos fallidos. Esperá 15 minutos e intentá de nuevo." };

  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const ok = !!u && u.active && (await bcrypt.compare(password, u.passwordHash));
  await db.insert(loginAttempts).values({ email, ip, success: ok });
  if (!ok || !u) return { error: "Correo o contraseña incorrectos" };

  await createSession(u.id);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, u.id));
  await logActivity({ id: u.id, name: u.name, email: u.email, role: u.role, clientId: u.clientId }, "login", "sesion", u.id, "Inicio de sesión");
  redirect(u.role === "admin" ? "/" : "/portal");
}

export async function logoutAction() {
  const u = await getCurrentUser();
  if (u) await logActivity(u, "logout", "sesion", u.id, "Cierre de sesión");
  await destroySession();
  redirect("/login");
}
