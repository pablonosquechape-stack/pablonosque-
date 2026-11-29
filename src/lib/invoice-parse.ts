// Extrae datos de una factura a partir del texto (OCR de imagen o capa de texto del PDF).
// Regla: solo se devuelve un dato si aparece con su etiqueta y con formato válido. Nunca se inventa.

export type ParsedInvoice = {
  number: string | null;
  issueDate: string | null; // YYYY-MM-DD
  dueDate: string | null;
  issuerName: string | null;
  issuerCuit: string | null; // 20-12345678-9
  amount: string | null; // "1234.56"
  currency: "ARS" | "USD" | null;
  warnings: string[];
};

/** Valida CUIT/CUIL con dígito verificador */
export function isValidCuit(raw: string) {
  const d = raw.replace(/\D/g, "");
  if (d.length !== 11) return false;
  const w = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = w.reduce((s, x, i) => s + x * Number(d[i]), 0);
  let check = 11 - (sum % 11);
  if (check === 11) check = 0;
  if (check === 10) check = 9; // caso especial aceptado por AFIP para algunos prefijos
  return check === Number(d[10]);
}
const fmtCuit = (d: string) => `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;

/** "1.234.567,89" | "1234567.89" | "1,234,567.89" → "1234567.89" */
export function parseAmount(raw: string): string | null {
  let s = raw.replace(/[^\d.,]/g, "").replace(/[.,]+$/, "");
  if (!/\d/.test(s)) return null;
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  const thousandsOnly = (sep: string) => new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(s);
  if (hasComma && hasDot) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (hasComma) {
    s = thousandsOnly(",") ? s.replace(/,/g, "") : s.replace(/,(?=.*,)/g, "").replace(",", ".");
  } else if (hasDot) {
    s = thousandsOnly(".") ? s.replace(/\./g, "") : s.replace(/\.(?=.*\.)/g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n.toFixed(2) : null;
}

function parseDate(dd: string, mm: string, yy: string): string | null {
  const y = yy.length === 2 ? `20${yy}` : yy;
  const d = Number(dd);
  const m = Number(mm);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(Number(y), m - 1, d));
  if (dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
const DATE = String.raw`(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4}|\d{2})`;

function findDate(text: string, labels: string[]): string | null {
  for (const l of labels) {
    const m = new RegExp(`${l}[^\\d\\n]{0,40}${DATE}`, "i").exec(text);
    if (m) {
      const r = parseDate(m[1], m[2], m[3]);
      if (r) return r;
    }
  }
  return null;
}

export function parseInvoiceText(input: string): ParsedInvoice {
  const text = input.replace(/\r/g, "").replace(/[ \t]+/g, " ");
  const warnings: string[] = [];

  // Número: formato ARCA/AFIP "Punto de Venta: 00002 Comp. Nro: 00000145"
  let number: string | null = null;
  const pv = /Punto\s+de\s+Venta\s*:?\s*(\d{1,5})[\s\S]{0,40}?Comp(?:robante)?\.?\s*N(?:ro|°|º|o)\.?\s*:?\s*(\d{1,8})/i.exec(text);
  if (pv) number = `${pv[1].padStart(5, "0")}-${pv[2].padStart(8, "0")}`;
  if (!number) {
    const m = /(?:Factura|Fact\.|Comprobante|Invoice)\s*(?:[ABCEM]\s+)?(?:N(?:ro|°|º|o|úmero)\.?|#)\s*:?\s*([A-Z]?\s?\d{1,5}\s?-\s?\d{1,8}|\d{3,})/i.exec(text);
    if (m) number = m[1].replace(/\s/g, "");
  }

  const issueDate = findDate(text, ["Fecha\\s+de\\s+Emisi[oó]n", "Fecha\\s+emisi[oó]n", "Emitida\\s+el", "Fecha(?!\\s+de\\s+(?:Vto|Venc))"]);
  const dueDate = findDate(text, ["Fecha\\s+de\\s+Vto\\.?(?:\\s+para\\s+el\\s+pago)?", "Vto\\.?\\s+para\\s+el\\s+pago", "Vencimiento", "Fecha\\s+de\\s+vencimiento", "Due\\s+date"]);

  // CUIT: el primero válido (en comprobantes ARCA el primero es el del emisor)
  let issuerCuit: string | null = null;
  const cuitRe = /\b(\d{2})\s?[-.]?\s?(\d{8})\s?[-.]?\s?(\d)\b/g;
  let mc: RegExpExecArray | null;
  const invalid: string[] = [];
  while ((mc = cuitRe.exec(text))) {
    const d = mc[1] + mc[2] + mc[3];
    if (!["20", "23", "24", "25", "26", "27", "30", "33", "34"].includes(mc[1])) continue;
    if (isValidCuit(d)) {
      issuerCuit = fmtCuit(d);
      break;
    } else invalid.push(fmtCuit(d));
  }
  if (!issuerCuit && invalid.length) warnings.push(`Se encontró un CUIT con dígito verificador inválido (${invalid[0]}); puede estar mal leído.`);

  let issuerName: string | null = null;
  const rn = /(?:Raz[oó]n\s+Social|Emisor|Nombre\s+o\s+Raz[oó]n\s+Social)\s*:?\s*([^\n]{3,80})/i.exec(text);
  if (rn) {
    issuerName = rn[1]
      .replace(/\s+(Fecha|CUIT|Domicilio|Condici[oó]n|Punto)\b.*$/i, "")
      .trim()
      .replace(/[|]+/g, "");
    if (issuerName.length < 3) issuerName = null;
  }

  let amount: string | null = null;
  const totalRe = /(?:Importe\s+Total|Total\s+a\s+pagar|Total\s+general|TOTAL)\s*:?\s*(?:\$|ARS|USD|U\$S|US\$)?\s*([\d][\d.,\s]*\d)/gi;
  let mt: RegExpExecArray | null;
  const totals: string[] = [];
  while ((mt = totalRe.exec(text))) {
    const a = parseAmount(mt[1].replace(/\s/g, ""));
    if (a) totals.push(a);
  }
  if (totals.length) amount = totals[totals.length - 1];

  let currency: "ARS" | "USD" | null = null;
  if (/\b(USD|U\$S|US\$|D[oó]lares?)\b/i.test(text)) currency = "USD";
  else if (/\$|\bARS\b|\bPesos?\b/i.test(text)) currency = "ARS";

  if (issueDate && dueDate && dueDate < issueDate) warnings.push("La fecha de vencimiento es anterior a la de emisión: verificala.");
  return { number, issueDate, dueDate, issuerName, issuerCuit, amount, currency, warnings };
}
