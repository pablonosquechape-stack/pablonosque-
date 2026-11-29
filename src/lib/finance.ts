// Cálculos financieros puros (sin acceso a la base): se testean en tests/finance.test.ts
import type { InvoiceStatus, JobBillingStatus } from "./constants";
import { round2 } from "./utils";

export type FJob = { id: string; price: string | number; currency: string; clientId: string };
export type FInvoice = {
  id: string;
  amount: string | number;
  currency: string;
  dueDate: string | null;
  issueDate: string;
  cancelled: boolean;
  clientId: string;
};
export type FInvoiceJob = { invoiceId: string; jobId: string; amount: string | number | null };
export type FPayment = {
  id: string;
  amount: string | number;
  currency: string;
  invoiceId: string | null;
  jobId: string | null;
  paidAt: string;
  clientId: string;
};

export type InvoiceCalc = { paid: number; balance: number; status: InvoiceStatus; overdue: boolean };
export type JobCalc = { price: number; invoiced: number; paid: number; balance: number; status: JobBillingStatus; overdue: boolean };

const n = (v: string | number | null | undefined) => (v == null || v === "" ? 0 : Number(v));
const EPS = 0.005;

export function computeFinance(
  jobs: FJob[],
  invoices: FInvoice[],
  invoiceJobs: FInvoiceJob[],
  payments: FPayment[],
  today: string,
) {
  const invById = new Map(invoices.map((i) => [i.id, i]));
  const jobById = new Map(jobs.map((j) => [j.id, j]));

  // --- Facturas ---
  const invoiceCalc = new Map<string, InvoiceCalc>();
  for (const inv of invoices) {
    const paid = round2(payments.filter((p) => p.invoiceId === inv.id).reduce((s, p) => s + n(p.amount), 0));
    const amount = n(inv.amount);
    const balance = inv.cancelled ? 0 : round2(Math.max(0, amount - paid));
    const overdue = !inv.cancelled && balance > EPS && !!inv.dueDate && inv.dueDate < today;
    let status: InvoiceStatus;
    if (inv.cancelled) status = "anulado";
    else if (paid >= amount - EPS) status = "pagado";
    else if (overdue) status = "vencido";
    else if (paid > EPS) status = "parcial";
    else if (inv.dueDate) status = "pendiente";
    else status = "facturado";
    invoiceCalc.set(inv.id, { paid, balance, status, overdue });
  }

  // --- Porción de cada factura asignada a cada trabajo ---
  const linksByInvoice = new Map<string, FInvoiceJob[]>();
  for (const l of invoiceJobs) {
    if (!invById.has(l.invoiceId) || !jobById.has(l.jobId)) continue;
    const arr = linksByInvoice.get(l.invoiceId) ?? [];
    arr.push(l);
    linksByInvoice.set(l.invoiceId, arr);
  }
  const portion = (l: FInvoiceJob, links: FInvoiceJob[]) => {
    if (l.amount != null && l.amount !== "") return n(l.amount);
    if (links.length === 1) return n(invById.get(l.invoiceId)!.amount);
    return n(jobById.get(l.jobId)!.price);
  };

  // --- Trabajos ---
  const jobCalc = new Map<string, JobCalc>();
  const acc = new Map<string, { invoiced: number; paid: number; overdue: boolean; hasDue: boolean }>();
  for (const j of jobs) acc.set(j.id, { invoiced: 0, paid: 0, overdue: false, hasDue: false });

  for (const [invId, links] of linksByInvoice) {
    const inv = invById.get(invId)!;
    if (inv.cancelled) continue;
    const ic = invoiceCalc.get(invId)!;
    const portions = links.map((l) => portion(l, links));
    const totalPortions = portions.reduce((a, b) => a + b, 0);
    // Pagos de la factura que no indican trabajo: se distribuyen proporcionalmente
    const unallocated = payments
      .filter((p) => p.invoiceId === invId && !p.jobId)
      .reduce((s, p) => s + n(p.amount), 0);
    links.forEach((l, idx) => {
      const a = acc.get(l.jobId)!;
      a.invoiced += portions[idx];
      if (totalPortions > 0) a.paid += (unallocated * portions[idx]) / totalPortions;
      if (ic.overdue) a.overdue = true;
      if (inv.dueDate) a.hasDue = true;
    });
  }
  // Pagos imputados directamente a un trabajo
  for (const p of payments) {
    if (p.jobId && acc.has(p.jobId)) acc.get(p.jobId)!.paid += n(p.amount);
  }

  for (const j of jobs) {
    const a = acc.get(j.id)!;
    const price = n(j.price);
    const paid = round2(a.paid);
    const invoiced = round2(a.invoiced);
    const balance = round2(Math.max(0, price - paid));
    let status: JobBillingStatus;
    if (price <= EPS && invoiced <= EPS) status = paid > EPS ? "pagado" : "sin_cargo";
    else if (paid >= price - EPS && price > EPS) status = "pagado";
    else if (a.overdue) status = "vencido";
    else if (paid > EPS) status = "parcial";
    else if (invoiced <= EPS) status = "no_facturado";
    else status = a.hasDue ? "pendiente" : "facturado";
    jobCalc.set(j.id, { price, invoiced, paid, balance, status, overdue: a.overdue });
  }

  return { invoiceCalc, jobCalc };
}

export type CurrencyTotals = Record<string, number>;
export const addTo = (t: CurrencyTotals, cur: string, v: number) => {
  if (!v && !(cur in t)) return; // no crear monedas con total cero
  t[cur] = round2((t[cur] ?? 0) + v);
};

/** Totales de facturación por moneda */
export function invoiceTotals(invoices: FInvoice[], calc: Map<string, InvoiceCalc>) {
  const facturado: CurrencyTotals = {};
  const cobrado: CurrencyTotals = {};
  const pendiente: CurrencyTotals = {};
  const vencido: CurrencyTotals = {};
  const parcial: CurrencyTotals = {};
  let parcialCount = 0;
  for (const inv of invoices) {
    if (inv.cancelled) continue;
    const c = calc.get(inv.id)!;
    addTo(facturado, inv.currency, n(inv.amount));
    addTo(cobrado, inv.currency, Math.min(c.paid, n(inv.amount)));
    addTo(pendiente, inv.currency, c.balance);
    if (c.overdue) addTo(vencido, inv.currency, c.balance);
    if (c.paid > EPS && c.balance > EPS) {
      parcialCount++;
      addTo(parcial, inv.currency, c.balance);
    }
  }
  return { facturado, cobrado, pendiente, vencido, parcial, parcialCount };
}
