import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, invoiceJobs, invoices, jobs, payments, projects, type Job } from "@/db/schema";
import { computeFinance } from "./finance";
import { ALERTS } from "./constants";
import { daysBetween, todayAR, toDateAR } from "./utils";

export async function getClientsWithProjects() {
  const cs = await db.select().from(clients).where(isNull(clients.deletedAt)).orderBy(asc(clients.name));
  const ps = await db.select().from(projects).where(isNull(projects.deletedAt)).orderBy(asc(projects.name));
  return cs.map((c) => ({ ...c, projects: ps.filter((p) => p.clientId === c.id) }));
}

/** Opciones para selects en cascada cliente → proyecto → trabajo */
export async function getPickerOptions() {
  const cs = await getClientsWithProjects();
  const js = await db
    .select({ id: jobs.id, code: jobs.code, title: jobs.title, clientId: jobs.clientId, projectId: jobs.projectId, price: jobs.price, currency: jobs.currency })
    .from(jobs)
    .where(isNull(jobs.deletedAt))
    .orderBy(desc(jobs.createdAt));
  return {
    clients: cs.map((c) => ({ id: c.id, name: c.name, projects: c.projects.map((p) => ({ id: p.id, name: p.name })) })),
    jobs: js,
  };
}
export type PickerOptions = Awaited<ReturnType<typeof getPickerOptions>>;

/** Carga todo lo necesario para los cálculos financieros (opcionalmente de un solo cliente). */
export async function getFinanceData(clientId?: string) {
  const jobRows = await db
    .select()
    .from(jobs)
    .where(clientId ? and(isNull(jobs.deletedAt), eq(jobs.clientId, clientId)) : isNull(jobs.deletedAt));
  const invRows = await db
    .select()
    .from(invoices)
    .where(clientId ? and(isNull(invoices.deletedAt), eq(invoices.clientId, clientId)) : isNull(invoices.deletedAt))
    .orderBy(desc(invoices.issueDate));
  const invIds = invRows.map((i) => i.id);
  const links = invIds.length ? await db.select().from(invoiceJobs).where(inArray(invoiceJobs.invoiceId, invIds)) : [];
  const payRows = await db
    .select()
    .from(payments)
    .where(clientId ? and(isNull(payments.deletedAt), eq(payments.clientId, clientId)) : isNull(payments.deletedAt))
    .orderBy(desc(payments.paidAt));
  const today = todayAR();
  const { invoiceCalc, jobCalc } = computeFinance(jobRows, invRows, links, payRows, today);
  return { jobs: jobRows, invoices: invRows, links, payments: payRows, invoiceCalc, jobCalc, today };
}
export type FinanceData = Awaited<ReturnType<typeof getFinanceData>>;

export type Alert = {
  kind: "guion" | "correcciones" | "atraso" | "vencida" | "por_vencer" | "pago" | "sin_aprobacion";
  severity: "alta" | "media";
  title: string;
  detail: string;
  href: string;
  date?: string | null;
};

const DONE = ["entregado", "cerrado"];

export function computeAlerts(fd: FinanceData, clientNames: Map<string, string>): Alert[] {
  const { today } = fd;
  const out: Alert[] = [];
  const cn = (id: string) => clientNames.get(id) ?? "";
  const since = (j: Job, d: string | null) => d ?? toDateAR(j.productionStatusSince);

  for (const j of fd.jobs) {
    const href = `/produccion/${j.id}`;
    const label = `${j.code} · ${j.title}`;
    if (["guion_enviado", "esperando_aprobacion"].includes(j.productionStatus)) {
      const d = daysBetween(since(j, j.scriptSentAt), today);
      if (d > ALERTS.scriptApprovalDays)
        out.push({ kind: "guion", severity: d > ALERTS.scriptApprovalDays * 2 ? "alta" : "media", title: `Guion esperando aprobación hace ${d} días`, detail: `${label} — ${cn(j.clientId)}`, href, date: j.scriptSentAt });
    }
    if (["esperando_correcciones", "en_correccion"].includes(j.productionStatus) || j.approvalStatus === "correcciones_solicitadas") {
      const d = daysBetween(since(j, j.correctionsRequestedAt), today);
      out.push({ kind: "correcciones", severity: d > ALERTS.correctionsDays ? "alta" : "media", title: `Video pendiente de corrección (${d} días)`, detail: `${label} — ${cn(j.clientId)}`, href, date: j.correctionsRequestedAt });
    }
    if (j.dueDate && j.dueDate < today && !DONE.includes(j.productionStatus) && !j.finalDeliveryAt) {
      out.push({ kind: "atraso", severity: "alta", title: `Entrega atrasada ${daysBetween(j.dueDate, today)} días`, detail: `${label} — ${cn(j.clientId)}`, href, date: j.dueDate });
    }
    const delivered = DONE.includes(j.productionStatus) || !!j.finalDeliveryAt || !!j.firstDeliveryAt;
    if (delivered && !["aprobado"].includes(j.approvalStatus) && j.productionStatus !== "cerrado") {
      const ref = j.finalDeliveryAt ?? j.firstDeliveryAt ?? toDateAR(j.productionStatusSince);
      const d = daysBetween(ref, today);
      if (d > ALERTS.scriptApprovalDays)
        out.push({ kind: "sin_aprobacion", severity: "media", title: `Entregado sin aprobación registrada (${d} días)`, detail: `${label} — ${cn(j.clientId)}`, href, date: ref });
    }
    const jc = fd.jobCalc.get(j.id)!;
    if (delivered && jc.balance > 0 && !jc.overdue) {
      out.push({ kind: "pago", severity: "media", title: `Pago pendiente: ${jc.balance.toLocaleString("es-AR", { style: "currency", currency: j.currency })}`, detail: `${label} — ${cn(j.clientId)}`, href });
    }
  }
  for (const inv of fd.invoices) {
    const c = fd.invoiceCalc.get(inv.id)!;
    const href = `/finanzas/facturas/${inv.id}`;
    if (c.overdue)
      out.push({ kind: "vencida", severity: "alta", title: `Factura ${inv.number} vencida hace ${daysBetween(inv.dueDate!, today)} días`, detail: `${cn(inv.clientId)} — saldo ${c.balance.toLocaleString("es-AR", { style: "currency", currency: inv.currency })}`, href, date: inv.dueDate });
    else if (c.balance > 0 && inv.dueDate && !inv.cancelled) {
      const d = daysBetween(today, inv.dueDate);
      if (d >= 0 && d <= ALERTS.dueSoonDays)
        out.push({ kind: "por_vencer", severity: "media", title: `Factura ${inv.number} vence ${d === 0 ? "hoy" : `en ${d} días`}`, detail: `${cn(inv.clientId)} — saldo ${c.balance.toLocaleString("es-AR", { style: "currency", currency: inv.currency })}`, href, date: inv.dueDate });
    }
  }
  return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "alta" ? -1 : 1));
}

export async function getAlerts() {
  const fd = await getFinanceData();
  const cs = await db.select({ id: clients.id, name: clients.name }).from(clients);
  return computeAlerts(fd, new Map(cs.map((c) => [c.id, c.name])));
}

/** Facturas con su saldo, para el formulario de pagos */
export async function getInvoiceOptions() {
  const fd = await getFinanceData();
  return fd.invoices
    .filter((i) => !i.cancelled)
    .map((i) => ({
      id: i.id,
      number: i.number,
      clientId: i.clientId,
      currency: i.currency,
      balance: fd.invoiceCalc.get(i.id)!.balance,
      jobIds: fd.links.filter((l) => l.invoiceId === i.id).map((l) => l.jobId),
    }));
}
