import "server-only";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { ClientReport } from "./report";
import { fmtDate as fmtDateUi, fmtDateTime, money } from "./utils";

// En exportaciones, una fecha vacía queda en blanco (no "—")
const fmtDate = (d: string | null | undefined) => (d ? fmtDateUi(d) : "");

const totalsText = (t: Record<string, number>) => {
  const e = Object.entries(t).filter(([, v]) => Math.abs(v) > 0.004);
  return e.length ? e.map(([c, v]) => money(v, c)).join(" + ") : money(0, "ARS");
};

// ---------------- CSV ----------------
export function reportToCsv(r: ClientReport) {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = (n: number) => n.toFixed(2).replace(".", ","); // formato regional (Excel en español)
  const lines: string[] = [];
  const row = (...c: unknown[]) => lines.push(c.map(esc).join(";"));
  row("Informe de trabajos", r.client.name, `Período ${fmtDate(r.from)} al ${fmtDate(r.to)}`);
  row();
  row("Código", "Video", "Proyecto", "Tipo", "Solicitado", "Entrega comprometida", "Primera entrega", "Aprobación definitiva", "Entrega final", "Producción", "Aprobación", "Pago", "Moneda", "Precio", "Cobrado", "Saldo");
  for (const j of r.jobs) row(j.code, j.title, j.project, j.type, fmtDate(j.requestedAt), fmtDate(j.dueDate), fmtDate(j.firstDeliveryAt), fmtDate(j.finalApprovalAt), fmtDate(j.finalDeliveryAt), j.production, j.approval, j.billing, j.currency, num(j.price), num(j.paid), num(j.balance));
  row();
  row("Facturas emitidas");
  row("Número", "Emisión", "Vencimiento", "Estado", "Moneda", "Importe", "Cobrado", "Saldo");
  for (const i of r.invoices) row(i.number, fmtDate(i.issueDate), fmtDate(i.dueDate), i.status, i.currency, num(i.amount), num(i.paid), num(i.balance));
  row();
  row("Pagos recibidos");
  row("Fecha", "Método", "Factura", "Trabajo", "Referencia", "Moneda", "Importe");
  for (const p of r.payments) row(fmtDate(p.paidAt), p.method, p.invoice, p.job, p.reference, p.currency, num(p.amount));
  row();
  row("Saldo pendiente a la fecha", totalsText(r.totals.saldo));
  return "﻿" + lines.join("\r\n"); // BOM para que Excel respete los acentos
}

// ---------------- Excel ----------------
export async function reportsToXlsx(reports: ClientReport[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Audiovisual Manager Pro";
  wb.created = new Date();
  const moneyFmt = '#,##0.00;[Red]-#,##0.00';
  const head = (ws: ExcelJS.Worksheet, r: number) => {
    const rw = ws.getRow(r);
    rw.font = { bold: true, color: { argb: "FFFFFFFF" } };
    rw.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2A4A" } };
  };
  for (const r of reports) {
    const name = r.client.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Cliente";
    const ws = wb.addWorksheet(name);
    ws.addRow([`Informe de trabajos — ${r.client.name}`]).font = { bold: true, size: 14 };
    ws.addRow([`Período: ${fmtDate(r.from)} al ${fmtDate(r.to)} · Generado: ${fmtDateTime(r.generatedAt)}`]);
    ws.addRow([`Proyectos: ${r.projects.map((p) => p.name).join(", ")}`]);
    ws.addRow([]);
    ws.addRow(["Solicitados", r.summary.solicitados, "Terminados", r.summary.terminados, "Entregados", r.summary.entregados, "Aprobados", r.summary.aprobados, "Pend. aprobación", r.summary.pendientesAprobacion]);
    ws.addRow([]);
    const h1 = ws.addRow(["Código", "Video", "Proyecto", "Tipo", "Solicitado", "Entrega comprometida", "Primera entrega", "Aprobación definitiva", "Entrega final", "Producción", "Aprobación", "Pago", "Moneda", "Precio", "Cobrado", "Saldo"]);
    head(ws, h1.number);
    for (const j of r.jobs) {
      const rw = ws.addRow([j.code, j.title, j.project, j.type, fmtDate(j.requestedAt), fmtDate(j.dueDate), fmtDate(j.firstDeliveryAt), fmtDate(j.finalApprovalAt), fmtDate(j.finalDeliveryAt), j.production, j.approval, j.billing, j.currency, j.price, j.paid, j.balance]);
      [14, 15, 16].forEach((c) => (rw.getCell(c).numFmt = moneyFmt));
    }
    ws.addRow([]);
    ws.addRow(["Facturas emitidas"]).font = { bold: true };
    const h2 = ws.addRow(["Número", "Emisión", "Vencimiento", "Estado", "Moneda", "Importe", "Cobrado", "Saldo"]);
    head(ws, h2.number);
    for (const i of r.invoices) {
      const rw = ws.addRow([i.number, fmtDate(i.issueDate), fmtDate(i.dueDate), i.status, i.currency, i.amount, i.paid, i.balance]);
      [6, 7, 8].forEach((c) => (rw.getCell(c).numFmt = moneyFmt));
    }
    ws.addRow([]);
    ws.addRow(["Pagos recibidos"]).font = { bold: true };
    const h3 = ws.addRow(["Fecha", "Método", "Factura", "Trabajo", "Referencia", "Moneda", "Importe"]);
    head(ws, h3.number);
    for (const p of r.payments) ws.addRow([fmtDate(p.paidAt), p.method, p.invoice, p.job, p.reference, p.currency, p.amount]).getCell(7).numFmt = moneyFmt;
    ws.addRow([]);
    ws.addRow(["Total facturado en el período", totalsText(r.totals.facturado)]).font = { bold: true };
    ws.addRow(["Total cobrado en el período", totalsText(r.totals.cobrado)]).font = { bold: true };
    ws.addRow(["Saldo pendiente a la fecha", totalsText(r.totals.saldo)]).font = { bold: true };
    ws.columns.forEach((c, i) => (c.width = [14, 36, 18, 12][i] ?? 16));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------------- PDF ----------------
const NAVY = "#0f2a4a";
const SKY = "#0ea5e9";
const GRAY = "#64748b";

type Col = { label: string; w: number; align?: "left" | "right" };

function table(doc: PDFKit.PDFDocument, cols: Col[], rows: string[][]) {
  const x0 = doc.page.margins.left;
  const fullW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const total = cols.reduce((s, c) => s + c.w, 0);
  const ws = cols.map((c) => (c.w / total) * fullW);
  const drawHead = () => {
    const y = doc.y;
    doc.rect(x0, y, fullW, 18).fill(NAVY);
    let x = x0;
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7.5);
    cols.forEach((c, i) => {
      doc.text(c.label, x + 3, y + 5, { width: ws[i] - 6, align: c.align ?? "left", lineBreak: false, ellipsis: true });
      x += ws[i];
    });
    doc.y = y + 18;
  };
  drawHead();
  doc.font("Helvetica").fontSize(7.5).fillColor("#111827");
  rows.forEach((r, ri) => {
    const h = Math.max(...r.map((cell, i) => doc.heightOfString(cell || " ", { width: ws[i] - 6 }))) + 6;
    if (doc.y + h > doc.page.height - doc.page.margins.bottom - 20) {
      doc.addPage();
      drawHead();
      doc.font("Helvetica").fontSize(7.5).fillColor("#111827");
    }
    const y = doc.y;
    if (ri % 2) doc.rect(x0, y, fullW, h).fill("#f1f5f9").fillColor("#111827");
    let x = x0;
    r.forEach((cell, i) => {
      doc.text(cell || "—", x + 3, y + 3, { width: ws[i] - 6, align: cols[i].align ?? "left" });
      x += ws[i];
    });
    doc.y = y + h;
  });
  doc.moveDown(0.8);
}

export function reportsToPdf(reports: ClientReport[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margins: { top: 40, bottom: 40, left: 36, right: 36 }, info: { Title: "Informe de trabajos", Creator: "Audiovisual Manager Pro" }, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    reports.forEach((r, idx) => {
      if (idx > 0) doc.addPage();
      const x0 = doc.page.margins.left;
      const fullW = doc.page.width - x0 - doc.page.margins.right;
      doc.rect(0, 0, doc.page.width, 70).fill(NAVY);
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(18).text("Informe de trabajos audiovisuales", x0, 18);
      doc.font("Helvetica").fontSize(10).fillColor("#bae6fd").text(`${r.client.name}${r.client.tradeName ? ` (${r.client.tradeName})` : ""}  ·  Período: ${fmtDate(r.from)} al ${fmtDate(r.to)}`, x0, 44);
      doc.y = 86;
      doc.fillColor(GRAY).fontSize(8).text(`Proyectos: ${r.projects.map((p) => p.name + (p.platform ? ` (${p.platform})` : "")).join(" · ") || "—"}`, x0);
      doc.moveDown(0.6);

      // Tarjetas resumen
      const cards: [string, string][] = [
        ["Solicitados", String(r.summary.solicitados)],
        ["Terminados", String(r.summary.terminados)],
        ["Entregados", String(r.summary.entregados)],
        ["Aprobados", String(r.summary.aprobados)],
        ["Pend. aprobación", String(r.summary.pendientesAprobacion)],
        ["Facturado", totalsText(r.totals.facturado)],
        ["Cobrado", totalsText(r.totals.cobrado)],
        ["Saldo pendiente", totalsText(r.totals.saldo)],
      ];
      const cw = fullW / cards.length;
      const cy = doc.y;
      cards.forEach(([l, v], i) => {
        const x = x0 + i * cw;
        doc.roundedRect(x + 2, cy, cw - 4, 42, 4).fillAndStroke("#f8fafc", "#e2e8f0");
        doc.fillColor(GRAY).font("Helvetica").fontSize(7).text(l, x + 8, cy + 7, { width: cw - 16 });
        doc.fillColor(i >= 5 ? NAVY : SKY).font("Helvetica-Bold").fontSize(i >= 5 ? 8.5 : 14).text(v, x + 8, cy + 19, { width: cw - 16 });
      });
      doc.y = cy + 54;

      doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(11).text("Trabajos", x0);
      doc.moveDown(0.3);
      table(
        doc,
        [
          { label: "Código", w: 9 }, { label: "Video", w: 22 }, { label: "Proyecto", w: 11 }, { label: "Solicitado", w: 8 }, { label: "Compromiso", w: 8 },
          { label: "Entrega final", w: 8 }, { label: "Producción", w: 12 }, { label: "Aprobación", w: 11 }, { label: "Pago", w: 9 }, { label: "Precio", w: 10, align: "right" }, { label: "Saldo", w: 10, align: "right" },
        ],
        r.jobs.map((j) => [j.code, j.title, j.project, fmtDate(j.requestedAt), fmtDate(j.dueDate), fmtDate(j.finalDeliveryAt), j.production, j.approval, j.billing, money(j.price, j.currency), money(j.balance, j.currency)]),
      );
      if (!r.jobs.length) doc.fillColor(GRAY).font("Helvetica").fontSize(9).text("Sin trabajos en el período.").moveDown();

      doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(11).text("Facturas emitidas", x0);
      doc.moveDown(0.3);
      if (r.invoices.length)
        table(doc, [{ label: "Número", w: 14 }, { label: "Emisión", w: 10 }, { label: "Vencimiento", w: 10 }, { label: "Estado", w: 12 }, { label: "Importe", w: 12, align: "right" }, { label: "Cobrado", w: 12, align: "right" }, { label: "Saldo", w: 12, align: "right" }], r.invoices.map((i) => [i.number, fmtDate(i.issueDate), fmtDate(i.dueDate), i.status, money(i.amount, i.currency), money(i.paid, i.currency), money(i.balance, i.currency)]));
      else doc.fillColor(GRAY).font("Helvetica").fontSize(9).text("Sin facturas emitidas en el período.").moveDown();

      doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(11).text("Pagos recibidos", x0);
      doc.moveDown(0.3);
      if (r.payments.length)
        table(doc, [{ label: "Fecha", w: 10 }, { label: "Método", w: 16 }, { label: "Factura", w: 14 }, { label: "Trabajo", w: 12 }, { label: "Referencia", w: 18 }, { label: "Importe", w: 14, align: "right" }], r.payments.map((p) => [fmtDate(p.paidAt), p.method, p.invoice, p.job, p.reference, money(p.amount, p.currency)]));
      else doc.fillColor(GRAY).font("Helvetica").fontSize(9).text("Sin pagos recibidos en el período.").moveDown();

      doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(10).text(`Saldo pendiente a la fecha: ${totalsText(r.totals.saldo)}`, x0);
    });

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.fillColor(GRAY).font("Helvetica").fontSize(7).text(`Generado el ${fmtDateTime(new Date())} · Audiovisual Manager Pro · Página ${i + 1} de ${range.count}`, doc.page.margins.left, doc.page.height - 24, { align: "center", width: doc.page.width - doc.page.margins.left - doc.page.margins.right });
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}
