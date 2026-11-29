import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, projects } from "@/db/schema";
import { getFinanceData } from "./data";
import { addTo, type CurrencyTotals } from "./finance";
import { APPROVAL_STATUSES, CONTENT_TYPES, INVOICE_STATUSES, JOB_BILLING_STATUSES, PAYMENT_METHODS, PRODUCTION_STATUSES, labelOf } from "./constants";

export type ReportJob = {
  code: string;
  title: string;
  project: string;
  type: string;
  requestedAt: string | null;
  firstDeliveryAt: string | null;
  finalApprovalAt: string | null;
  finalDeliveryAt: string | null;
  dueDate: string | null;
  production: string;
  approval: string;
  billing: string;
  price: number;
  paid: number;
  balance: number;
  currency: string;
};

export type ClientReport = Awaited<ReturnType<typeof buildClientReport>>;

const FINISHED = ["aprobado_definitivo", "entregado", "cerrado"];
const inP = (d: string | null | undefined, from: string, to: string) => !!d && d >= from && d <= to;

export async function buildClientReport(clientId: string, from: string, to: string) {
  const [client] = await db.select().from(clients).where(and(eq(clients.id, clientId), isNull(clients.deletedAt)));
  if (!client) throw new Error("Cliente inexistente");
  const ps = await db.select().from(projects).where(and(eq(projects.clientId, clientId), isNull(projects.deletedAt))).orderBy(asc(projects.name));
  const pname = new Map(ps.map((p) => [p.id, p.name]));
  const fd = await getFinanceData(clientId);

  // Trabajos con actividad en el período (solicitados, entregados o aprobados en el rango) + los que siguen abiertos
  const jobs = fd.jobs
    .filter((j) => inP(j.requestedAt, from, to) || inP(j.finalDeliveryAt, from, to) || inP(j.firstDeliveryAt, from, to) || inP(j.finalApprovalAt, from, to) || (!["cerrado"].includes(j.productionStatus) && (j.requestedAt ?? "") <= to))
    .sort((a, b) => (a.requestedAt ?? "").localeCompare(b.requestedAt ?? ""));

  const rows: ReportJob[] = jobs.map((j) => {
    const c = fd.jobCalc.get(j.id)!;
    return {
      code: j.code,
      title: j.title,
      project: pname.get(j.projectId) ?? "",
      type: labelOf(CONTENT_TYPES, j.contentType),
      requestedAt: j.requestedAt,
      firstDeliveryAt: j.firstDeliveryAt,
      finalApprovalAt: j.finalApprovalAt,
      finalDeliveryAt: j.finalDeliveryAt,
      dueDate: j.dueDate,
      production: labelOf(PRODUCTION_STATUSES, j.productionStatus),
      approval: labelOf(APPROVAL_STATUSES, j.approvalStatus),
      billing: labelOf(JOB_BILLING_STATUSES, c.status),
      price: c.price,
      paid: c.paid,
      balance: c.balance,
      currency: j.currency,
    };
  });

  const summary = {
    solicitados: jobs.filter((j) => inP(j.requestedAt, from, to)).length,
    terminados: jobs.filter((j) => FINISHED.includes(j.productionStatus) && (inP(j.finalApprovalAt, from, to) || inP(j.finalDeliveryAt, from, to))).length,
    entregados: jobs.filter((j) => inP(j.finalDeliveryAt, from, to)).length,
    aprobados: jobs.filter((j) => j.approvalStatus === "aprobado" && (j.finalApprovalAt ? inP(j.finalApprovalAt, from, to) : inP(j.finalDeliveryAt, from, to))).length,
    pendientesAprobacion: fd.jobs.filter((j) => j.approvalStatus === "pendiente" || ["guion_enviado", "esperando_aprobacion"].includes(j.productionStatus)).length,
    enCurso: jobs.filter((j) => !FINISHED.includes(j.productionStatus)).length,
  };

  const invoices = fd.invoices
    .filter((i) => inP(i.issueDate, from, to))
    .map((i) => {
      const c = fd.invoiceCalc.get(i.id)!;
      return { number: i.number, issueDate: i.issueDate, dueDate: i.dueDate, amount: Number(i.amount), currency: i.currency, status: labelOf(INVOICE_STATUSES, c.status), paid: c.paid, balance: c.balance, cancelled: i.cancelled };
    })
    .sort((a, b) => a.issueDate.localeCompare(b.issueDate));
  const invNumber = new Map(fd.invoices.map((i) => [i.id, i.number]));
  const jobCode = new Map(fd.jobs.map((j) => [j.id, j.code]));
  const payments = fd.payments
    .filter((p) => inP(p.paidAt, from, to))
    .map((p) => ({ paidAt: p.paidAt, amount: Number(p.amount), currency: p.currency, method: labelOf(PAYMENT_METHODS, p.method), invoice: p.invoiceId ? invNumber.get(p.invoiceId) ?? "" : "", job: p.jobId ? jobCode.get(p.jobId) ?? "" : "", reference: p.reference ?? "" }))
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt));

  const facturado: CurrencyTotals = {};
  invoices.filter((i) => !i.cancelled).forEach((i) => addTo(facturado, i.currency, i.amount));
  const cobrado: CurrencyTotals = {};
  payments.forEach((p) => addTo(cobrado, p.currency, p.amount));
  // Saldo pendiente a la fecha (todas las facturas impagas + trabajos con precio no facturados)
  const saldo: CurrencyTotals = {};
  for (const i of fd.invoices) addTo(saldo, i.currency, fd.invoiceCalc.get(i.id)!.balance);
  for (const j of fd.jobs) {
    const c = fd.jobCalc.get(j.id)!;
    if (c.status === "no_facturado" && c.balance > 0) addTo(saldo, j.currency, c.balance);
  }

  return {
    client: { id: client.id, name: client.name, tradeName: client.tradeName, contactName: client.contactName, email: client.email },
    projects: ps.map((p) => ({ name: p.name, platform: p.platform })),
    from,
    to,
    generatedAt: new Date(),
    summary,
    jobs: rows,
    invoices,
    payments,
    totals: { facturado, cobrado, saldo },
  };
}

export function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
}
