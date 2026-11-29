import "server-only";
import { formatInTimeZone } from "date-fns-tz";
import { TIMEZONE, PRODUCTION_STATUSES } from "./constants";
import type { FinanceData } from "./data";
import { addTo, invoiceTotals, type CurrencyTotals } from "./finance";
import { round2 } from "./utils";

export const IN_PRODUCTION = ["esperando_guion", "guion_recibido", "guion_enviado", "esperando_aprobacion", "aprobado_edicion", "en_edicion", "primera_version", "esperando_correcciones", "en_correccion", "aprobado_definitivo"];
export const DELIVERED = ["entregado", "cerrado"];

/** Últimos N meses en formato YYYY-MM (hora argentina) */
export function lastMonths(n: number) {
  const now = new Date();
  const [y, m] = formatInTimeZone(now, TIMEZONE, "yyyy-MM").split("-").map(Number);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export function computeDashboard(fd: FinanceData) {
  const month = fd.today.slice(0, 7);
  const n = (v: string) => Number(v);
  const isDelivered = (j: FinanceData["jobs"][number]) => DELIVERED.includes(j.productionStatus) || !!j.finalDeliveryAt;

  const counts = {
    total: fd.jobs.length,
    requestedThisMonth: fd.jobs.filter((j) => (j.requestedAt ?? j.createdAt.toISOString()).slice(0, 7) === month).length,
    solicitados: fd.jobs.filter((j) => j.productionStatus === "solicitado").length,
    enProduccion: fd.jobs.filter((j) => IN_PRODUCTION.includes(j.productionStatus)).length,
    pendAprobacion: fd.jobs.filter((j) => j.approvalStatus === "pendiente").length,
    entregados: fd.jobs.filter(isDelivered).length,
    aprobados: fd.jobs.filter((j) => j.approvalStatus === "aprobado").length,
    pendPago: fd.jobs.filter((j) => (fd.jobCalc.get(j.id)?.balance ?? 0) > 0).length,
  };

  const tot = invoiceTotals(fd.invoices, fd.invoiceCalc);
  const facturadoMes: CurrencyTotals = {};
  for (const inv of fd.invoices) if (!inv.cancelled && inv.issueDate.slice(0, 7) === month) addTo(facturadoMes, inv.currency, n(inv.amount));
  const cobradoMes: CurrencyTotals = {};
  const cobradoTotal: CurrencyTotals = {};
  for (const p of fd.payments) {
    addTo(cobradoTotal, p.currency, n(p.amount));
    if (p.paidAt.slice(0, 7) === month) addTo(cobradoMes, p.currency, n(p.amount));
  }
  // Pendiente de cobro = saldo de facturas + trabajos con precio que aún no se facturaron
  const pendiente: CurrencyTotals = { ...tot.pendiente };
  for (const j of fd.jobs) {
    const c = fd.jobCalc.get(j.id)!;
    if (c.status === "no_facturado" && c.balance > 0) addTo(pendiente, j.currency, c.balance);
  }

  const months = lastMonths(12);
  const prod = months.map((m) => ({
    mes: m,
    solicitados: fd.jobs.filter((j) => (j.requestedAt ?? j.createdAt.toISOString().slice(0, 10)).slice(0, 7) === m).length,
    entregados: fd.jobs.filter((j) => (j.finalDeliveryAt ?? "").slice(0, 7) === m).length,
  }));
  const ingresos = months.map((m) => {
    const row: Record<string, string | number> = { mes: m, ARS: 0, USD: 0 };
    for (const p of fd.payments) if (p.paidAt.slice(0, 7) === m) row[p.currency] = round2((row[p.currency] as number) + n(p.amount));
    return row;
  });
  const statusDist = PRODUCTION_STATUSES.map((s) => ({ estado: s.label, cantidad: fd.jobs.filter((j) => j.productionStatus === s.key).length })).filter((r) => r.cantidad > 0);

  return { counts, tot, facturadoMes, cobradoMes, cobradoTotal, pendiente, prod, ingresos, statusDist, month };
}
