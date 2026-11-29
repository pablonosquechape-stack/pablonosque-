import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatInTimeZone } from "date-fns-tz";
import { es } from "date-fns/locale";
import { TIMEZONE } from "./constants";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function money(value: number | string | null | undefined, currency: string = "ARS") {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
}

/** Fecha de hoy (YYYY-MM-DD) en Buenos Aires */
export function todayAR(): string {
  return formatInTimeZone(new Date(), TIMEZONE, "yyyy-MM-dd");
}

/** Formatea una fecha "YYYY-MM-DD" como dd/mm/aaaa sin corrimientos de zona horaria */
export function fmtDate(d: string | null | undefined) {
  if (!d) return "—";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
}

export function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  return formatInTimeZone(new Date(d), TIMEZONE, "dd/MM/yyyy HH:mm", { locale: es });
}

export function fmtMonth(ym: string) {
  const [y, m] = ym.split("-");
  const names = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${names[Number(m) - 1]} ${y.slice(2)}`;
}

/** Diferencia en días entre dos fechas YYYY-MM-DD (b - a) */
export function daysBetween(a: string, b: string) {
  const da = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const dbb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((dbb - da) / 86400000);
}

/** Convierte un instante a YYYY-MM-DD en hora argentina */
export function toDateAR(d: Date | string) {
  return formatInTimeZone(new Date(d), TIMEZONE, "yyyy-MM-dd");
}

/** "YYYY-MM-DDTHH:mm" (input datetime-local, hora argentina) → Date */
export function parseLocalDateTimeAR(v: string): Date {
  // Argentina no usa horario de verano: UTC-3 fijo.
  const s = v.length === 10 ? `${v}T12:00` : v;
  return new Date(`${s}:00-03:00`);
}

export function nowLocalInputAR() {
  return formatInTimeZone(new Date(), TIMEZONE, "yyyy-MM-dd'T'HH:mm");
}

export function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}
