import "server-only";
import type { FinanceData } from "./data";
import { ALERTS } from "./constants";
import { toDateAR } from "./utils";

export type CalItem = { date: string; kind: "entrega" | "entregado" | "aprobacion" | "vencimiento" | "pago" | "publicacion"; title: string; href: string; late?: boolean };

export const CAL_KINDS: Record<CalItem["kind"], { label: string; cls: string }> = {
  entrega: { label: "Entrega comprometida", cls: "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200" },
  entregado: { label: "Entrega realizada", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" },
  aprobacion: { label: "Aprobación pendiente (esperada)", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  vencimiento: { label: "Vencimiento de factura", cls: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200" },
  pago: { label: "Pago recibido", cls: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200" },
  publicacion: { label: "Publicación programada", cls: "bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-200" },
};

function addDays(d: string, n: number) {
  const dt = new Date(`${d}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

export function calendarItems(fd: FinanceData, clientNames: Map<string, string>): CalItem[] {
  const out: CalItem[] = [];
  for (const j of fd.jobs) {
    const t = `${j.code} ${j.title} · ${clientNames.get(j.clientId) ?? ""}`;
    const href = `/produccion/${j.id}`;
    const done = ["entregado", "cerrado"].includes(j.productionStatus) || !!j.finalDeliveryAt;
    if (j.dueDate && !done) out.push({ date: j.dueDate, kind: "entrega", title: t, href, late: j.dueDate < fd.today });
    if (j.finalDeliveryAt) out.push({ date: j.finalDeliveryAt, kind: "entregado", title: t, href });
    if (j.approvalStatus === "pendiente" || ["guion_enviado", "esperando_aprobacion"].includes(j.productionStatus)) {
      const since = j.scriptSentAt ?? toDateAR(j.approvalStatusSince);
      const exp = addDays(since, ALERTS.scriptApprovalDays);
      out.push({ date: exp, kind: "aprobacion", title: t, href, late: exp < fd.today });
    }
    if (j.publishedAt) out.push({ date: j.publishedAt, kind: "publicacion", title: t, href });
  }
  for (const i of fd.invoices) {
    const c = fd.invoiceCalc.get(i.id)!;
    if (i.dueDate && c.balance > 0 && !i.cancelled) out.push({ date: i.dueDate, kind: "vencimiento", title: `Factura ${i.number} · ${clientNames.get(i.clientId) ?? ""}`, href: `/finanzas/facturas/${i.id}`, late: c.overdue });
  }
  for (const p of fd.payments) out.push({ date: p.paidAt, kind: "pago", title: `${Number(p.amount).toLocaleString("es-AR", { style: "currency", currency: p.currency })} · ${clientNames.get(p.clientId) ?? ""}`, href: `/finanzas/pagos/${p.id}` });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
