import { test } from "node:test";
import assert from "node:assert/strict";
import { computeFinance, invoiceTotals, type FInvoice, type FJob, type FPayment } from "../src/lib/finance";

const TODAY = "2026-11-28";
const job = (id: string, price: number, currency = "ARS"): FJob => ({ id, price: String(price), currency, clientId: "c1" });
const inv = (id: string, amount: number, o: Partial<FInvoice> = {}): FInvoice => ({ id, amount: String(amount), currency: "ARS", dueDate: null, issueDate: "2026-11-01", cancelled: false, clientId: "c1", ...o });
const pay = (id: string, amount: number, o: Partial<FPayment> = {}): FPayment => ({ id, amount: String(amount), currency: "ARS", invoiceId: null, jobId: null, paidAt: "2026-11-10", clientId: "c1", ...o });

test("trabajo sin factura ni pagos: no facturado, saldo = precio", () => {
  const { jobCalc } = computeFinance([job("j1", 1000)], [], [], [], TODAY);
  assert.deepEqual(jobCalc.get("j1"), { price: 1000, invoiced: 0, paid: 0, balance: 1000, status: "no_facturado", overdue: false });
});

test("factura sin vencimiento → facturado; con vencimiento futuro → pendiente; vencida → vencido", () => {
  const r = computeFinance([job("j1", 100)], [inv("i1", 100), inv("i2", 100, { dueDate: "2026-12-10" }), inv("i3", 100, { dueDate: "2026-11-01" })], [{ invoiceId: "i1", jobId: "j1", amount: null }], [], TODAY);
  assert.equal(r.invoiceCalc.get("i1")!.status, "facturado");
  assert.equal(r.invoiceCalc.get("i2")!.status, "pendiente");
  assert.equal(r.invoiceCalc.get("i3")!.status, "vencido");
  assert.equal(r.jobCalc.get("j1")!.status, "facturado");
});

test("pago parcial y luego total", () => {
  const jobs = [job("j1", 85000)];
  const invs = [inv("i1", 85000, { dueDate: "2026-12-30" })];
  const links = [{ invoiceId: "i1", jobId: "j1", amount: null }];
  let r = computeFinance(jobs, invs, links, [pay("p1", 50000, { invoiceId: "i1" })], TODAY);
  assert.equal(r.invoiceCalc.get("i1")!.status, "parcial");
  assert.equal(r.invoiceCalc.get("i1")!.balance, 35000);
  assert.equal(r.jobCalc.get("j1")!.status, "parcial");
  assert.equal(r.jobCalc.get("j1")!.balance, 35000);
  r = computeFinance(jobs, invs, links, [pay("p1", 50000, { invoiceId: "i1" }), pay("p2", 35000, { invoiceId: "i1" })], TODAY);
  assert.equal(r.invoiceCalc.get("i1")!.status, "pagado");
  assert.equal(r.jobCalc.get("j1")!.status, "pagado");
  assert.equal(r.jobCalc.get("j1")!.balance, 0);
});

test("una factura para varios trabajos: el pago se distribuye proporcionalmente", () => {
  const jobs = [job("a", 100), job("b", 300)];
  const invs = [inv("i1", 400)];
  const links = [{ invoiceId: "i1", jobId: "a", amount: null }, { invoiceId: "i1", jobId: "b", amount: null }];
  const r = computeFinance(jobs, invs, links, [pay("p1", 200, { invoiceId: "i1" })], TODAY);
  assert.equal(r.jobCalc.get("a")!.paid, 50);
  assert.equal(r.jobCalc.get("b")!.paid, 150);
  assert.equal(r.invoiceCalc.get("i1")!.balance, 200);
});

test("porciones explícitas por trabajo", () => {
  const jobs = [job("a", 100), job("b", 100)];
  const links = [{ invoiceId: "i1", jobId: "a", amount: "150" }, { invoiceId: "i1", jobId: "b", amount: "50" }];
  const r = computeFinance(jobs, [inv("i1", 200)], links, [pay("p1", 100, { invoiceId: "i1" })], TODAY);
  assert.equal(r.jobCalc.get("a")!.paid, 75);
  assert.equal(r.jobCalc.get("b")!.paid, 25);
});

test("un trabajo con varios pagos directos", () => {
  const r = computeFinance([job("j1", 1000)], [], [], [pay("p1", 300, { jobId: "j1" }), pay("p2", 200, { jobId: "j1" })], TODAY);
  assert.equal(r.jobCalc.get("j1")!.paid, 500);
  assert.equal(r.jobCalc.get("j1")!.status, "parcial");
});

test("factura anulada no suma saldo pendiente ni facturado", () => {
  const invs = [inv("i1", 500, { cancelled: true, dueDate: "2026-10-01" }), inv("i2", 300)];
  const r = computeFinance([], invs, [], [], TODAY);
  assert.equal(r.invoiceCalc.get("i1")!.status, "anulado");
  const t = invoiceTotals(invs, r.invoiceCalc);
  assert.deepEqual(t.facturado, { ARS: 300 });
  assert.deepEqual(t.pendiente, { ARS: 300 });
  assert.deepEqual(t.vencido, {});
});

test("totales separados por moneda (ARS y USD no se mezclan)", () => {
  const invs = [inv("i1", 1000), inv("i2", 200, { currency: "USD", dueDate: "2026-11-01" })];
  const r = computeFinance([], invs, [], [pay("p1", 50, { invoiceId: "i2", currency: "USD" })], TODAY);
  const t = invoiceTotals(invs, r.invoiceCalc);
  assert.deepEqual(t.facturado, { ARS: 1000, USD: 200 });
  assert.deepEqual(t.cobrado, { USD: 50 });
  assert.deepEqual(t.vencido, { USD: 150 });
  assert.equal(t.parcialCount, 1);
});

test("trabajo sin precio y sin factura: sin cargo", () => {
  const r = computeFinance([job("j1", 0)], [], [], [], TODAY);
  assert.equal(r.jobCalc.get("j1")!.status, "sin_cargo");
});

test("adjuntar comprobante no cambia saldos: solo cuentan pagos registrados", () => {
  // No existe pago → sigue pendiente aunque haya archivos (los archivos no participan del cálculo)
  const r = computeFinance([job("j1", 100)], [inv("i1", 100)], [{ invoiceId: "i1", jobId: "j1", amount: null }], [], TODAY);
  assert.equal(r.invoiceCalc.get("i1")!.paid, 0);
  assert.notEqual(r.jobCalc.get("j1")!.status, "pagado");
});
