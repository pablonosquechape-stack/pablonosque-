import { test } from "node:test";
import assert from "node:assert/strict";
import { parseInvoiceText, parseAmount, isValidCuit } from "../src/lib/invoice-parse";

test("importes en formatos argentino e internacional", () => {
  assert.equal(parseAmount("85.000,00"), "85000.00");
  assert.equal(parseAmount("85.000"), "85000.00");
  assert.equal(parseAmount("1.234.567,89"), "1234567.89");
  assert.equal(parseAmount("1,234.50"), "1234.50");
  assert.equal(parseAmount("240500.5"), "240500.50");
  assert.equal(parseAmount("123,45"), "123.45");
  assert.equal(parseAmount("abc"), null);
});

test("CUIT con dígito verificador", () => {
  assert.equal(isValidCuit("20301234567"), isValidCuit("20-30123456-7")); // el formato no importa
  assert.equal(isValidCuit("20-12345678-6"), true);
  assert.equal(isValidCuit("20-12345678-0"), false);
});

test("factura ARCA/AFIP completa", () => {
  const t = `FACTURA C\nPunto de Venta: 00002 Comp. Nro: 00000145\nFecha de Emisión: 15/11/2026\nRazón Social: PABLO EDITOR AUDIOVISUAL\nCUIT: 20-12345678-6\nFecha de Vto. para el pago: 30/11/2026\nImporte Total: $ 85.000,00`;
  const r = parseInvoiceText(t);
  assert.equal(r.number, "00002-00000145");
  assert.equal(r.issueDate, "2026-11-15");
  assert.equal(r.dueDate, "2026-11-30");
  assert.equal(r.issuerName, "PABLO EDITOR AUDIOVISUAL");
  assert.equal(r.issuerCuit, "20-12345678-6");
  assert.equal(r.amount, "85000.00");
  assert.equal(r.currency, "ARS");
});

test("no inventa datos ilegibles o ausentes", () => {
  const r = parseInvoiceText("hola, te paso la factura ### ilegible ~~ 3?/1?/20?? total ???");
  assert.equal(r.number, null);
  assert.equal(r.issueDate, null);
  assert.equal(r.dueDate, null);
  assert.equal(r.issuerCuit, null);
  assert.equal(r.amount, null);
  assert.equal(r.issuerName, null);
});

test("CUIT mal leído genera advertencia y no se usa", () => {
  const r = parseInvoiceText("CUIT: 20-12345678-0\nImporte Total: USD 500");
  assert.equal(r.issuerCuit, null);
  assert.ok(r.warnings.some((w) => w.includes("CUIT")));
  assert.equal(r.currency, "USD");
  assert.equal(r.amount, "500.00");
});

test("fecha inválida (31/02) se descarta", () => {
  assert.equal(parseInvoiceText("Fecha de Emisión: 31/02/2026").issueDate, null);
});
