import { z } from "zod";
import type { ActionState } from "@/components/client/forms";

export const optText = z
  .string()
  .trim()
  .max(5000)
  .optional()
  .transform((v) => (v ? v : null));
export const reqText = (msg: string) => z.string().trim().min(1, msg).max(500);
export const optDate = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Fecha inválida");
export const reqDate = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg);
export const optUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.string().uuid().safeParse(v).success, "Identificador inválido");
export const amount = (msg = "Importe inválido") =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."))
    .refine((v) => v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0, msg)
    .transform((v) => Number(v).toFixed(2));
export const optUrl = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/\S+$/i.test(v), "El enlace debe empezar con http:// o https://");
export const currency = z.enum(["ARS", "USD"]);
export const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.null(), z.undefined(), z.literal("")])
  .transform((v) => v === "on" || v === "true");

/** Convierte FormData en objeto plano (los campos repetidos quedan como arreglo si se pide) */
export function formObject(fd: FormData, arrays: string[] = []) {
  const o: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string") continue;
    if (arrays.includes(k)) {
      o[k] = (o[k] as string[] | undefined) ?? [];
      (o[k] as string[]).push(v);
    } else o[k] = v;
  }
  for (const a of arrays) o[a] ??= [];
  return o;
}

export function zodError(err: z.ZodError): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const i of err.issues) fieldErrors[i.path.join(".")] ??= i.message;
  return { error: "Revisá los campos marcados: " + Object.values(fieldErrors).slice(0, 3).join(" · "), fieldErrors };
}

export function errorMessage(e: unknown): ActionState {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
  console.error(e);
  return { error: e instanceof Error ? e.message : "Ocurrió un error inesperado" };
}
