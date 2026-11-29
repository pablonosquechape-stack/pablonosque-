"use client";
import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { ScanText, Loader2, CheckCircle2, AlertTriangle, UploadCloud, X } from "lucide-react";
import type { Invoice } from "@/db/schema";
import type { PickerOptions } from "@/lib/data";
import { parseInvoiceText, type ParsedInvoice } from "@/lib/invoice-parse";
import { CURRENCIES } from "@/lib/constants";
import { Button, Card, Field, Input, Select, Textarea, LinkButton } from "@/components/ui";
import { SubmitButton } from "@/components/client/forms";
import { saveInvoice, extractPdfText } from "@/app/actions/finance";
import { validateFileName, kindOf, ACCEPT_ATTR } from "@/lib/file-types";
import { cn, fmtDate, money } from "@/lib/utils";

const FIELD_LABELS: Record<keyof Omit<ParsedInvoice, "warnings">, string> = {
  number: "Número de factura",
  issueDate: "Fecha de emisión",
  issuerName: "Emisor",
  issuerCuit: "CUIT",
  amount: "Importe total",
  currency: "Moneda",
  dueDate: "Fecha de vencimiento",
};

async function uploadInvoiceFile(file: File, invoiceId: string, clientId: string, documentDate: string, ocr: ParsedInvoice | null) {
  const meta = { name: file.name, size: file.size, category: "factura_emitida", invoiceId, clientId, documentDate, description: ocr ? "Factura original (datos leídos por OCR y confirmados manualmente)" : "Factura original", visibleToClient: false, addToHistory: false };
  const json = JSON.stringify(meta);
  const r = await fetch("/api/upload", {
    method: "PUT",
    headers: { "x-file-meta": btoa(String.fromCharCode(...new TextEncoder().encode(json))), "Content-Type": "application/octet-stream" },
    body: file,
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? "No se pudo guardar el archivo");
}

export function InvoiceForm({
  options,
  invoice,
  linkedJobIds = [],
  linkedAmounts = {},
  defaultJobId,
  existingFile,
  today,
}: {
  options: PickerOptions;
  invoice?: Invoice;
  linkedJobIds?: string[];
  linkedAmounts?: Record<string, string | null>;
  defaultJobId?: string;
  existingFile?: { id: string; name: string; mime: string };
  today: string;
}) {
  const router = useRouter();
  const defJob = options.jobs.find((j) => j.id === defaultJobId);
  const [clientId, setClientId] = React.useState(invoice?.clientId ?? defJob?.clientId ?? "");
  const [currency, setCurrency] = React.useState<string>(invoice?.currency ?? defJob?.currency ?? "ARS");
  const [selected, setSelected] = React.useState<string[]>(invoice ? linkedJobIds : defJob ? [defJob.id] : []);
  const [file, setFile] = React.useState<File | null>(null);
  const [ocrState, setOcrState] = React.useState<"idle" | "reading" | "done" | "error">("idle");
  const [ocrMsg, setOcrMsg] = React.useState("");
  const [ocrProgress, setOcrProgress] = React.useState(0);
  const [parsed, setParsed] = React.useState<ParsedInvoice | null>(null);
  const [applied, setApplied] = React.useState<Record<string, boolean>>({});
  const [rawText, setRawText] = React.useState("");
  const [uploadErr, setUploadErr] = React.useState<string | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [state, action] = useActionState(saveInvoice, null);
  const [finishing, setFinishing] = React.useState(false);

  // Tras guardar: subir el archivo original y abrir la factura
  React.useEffect(() => {
    if (!state?.ok || !state.id) return;
    (async () => {
      setFinishing(true);
      try {
        if (file) {
          const issue = (formRef.current?.querySelector('[name="issueDate"]') as HTMLInputElement)?.value || today;
          await uploadInvoiceFile(file, state.id!, clientId, issue, parsed);
        }
        router.push(`/finanzas/facturas/${state.id}`);
      } catch (e) {
        setUploadErr(`La factura se guardó, pero el archivo no: ${(e as Error).message}. Podés adjuntarlo desde la ficha de la factura.`);
        setFinishing(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  async function runOcr(f: Blob, name: string) {
    setParsed(null);
    setApplied({});
    setOcrState("reading");
    setOcrProgress(0);
    try {
      let text = "";
      const v = validateFileName(name);
      const mime = v.ok ? v.mime : f.type;
      if (mime === "application/pdf") {
        setOcrMsg("Leyendo el texto del PDF…");
        const fd = new FormData();
        fd.set("file", new File([f], name, { type: "application/pdf" }));
        const r = await extractPdfText(fd);
        if (r.error) throw new Error(r.error);
        text = r.text ?? "";
      } else if (kindOf(mime) === "image") {
        setOcrMsg("Reconociendo texto en la imagen (OCR)… la primera vez puede tardar unos segundos.");
        const { createWorker } = await import("tesseract.js");
        // Motor y diccionario alojados en la propia app (/public/ocr): no depende de servicios externos.
        const worker = await createWorker("spa", 1, {
          workerPath: "/ocr/worker.min.js",
          corePath: "/ocr/core",
          langPath: "/ocr/lang",
          gzip: true,
          logger: (m: { status: string; progress: number }) => m.status === "recognizing text" && setOcrProgress(Math.round(m.progress * 100)),
        });
        const { data } = await worker.recognize(f);
        await worker.terminate();
        text = data.text;
      } else throw new Error("La lectura automática funciona con imágenes (JPG/PNG) y PDF.");
      setRawText(text);
      const p = parseInvoiceText(text);
      setParsed(p);
      const found = Object.keys(FIELD_LABELS).filter((k) => p[k as keyof ParsedInvoice]);
      setOcrState("done");
      setOcrMsg(found.length ? `Se detectaron ${found.length} de 7 datos. Revisalos y aplicalos al formulario.` : "No se pudo reconocer ningún dato con seguridad. Cargá los datos a mano.");
    } catch (e) {
      setOcrState("error");
      setOcrMsg((e as Error).message || "No se pudo leer el archivo");
    }
  }

  function pick(f: File) {
    const v = validateFileName(f.name);
    if (!v.ok) {
      setOcrState("error");
      setOcrMsg(v.error);
      return;
    }
    setFile(f);
    runOcr(f, f.name);
  }

  // Archivo existente del archivo documental (?archivo=ID)
  React.useEffect(() => {
    if (!existingFile) return;
    fetch(`/api/files/${existingFile.id}`)
      .then((r) => r.blob())
      .then((b) => runOcr(b, existingFile.name))
      .catch(() => setOcrState("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pegar imagen de factura con Ctrl+V
  React.useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = e.clipboardData?.files?.[0];
      if (!f) return;
      e.preventDefault();
      const ext = (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
      pick(new File([f], `factura-pegada-${Date.now()}.${ext}`, { type: f.type }));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function apply(key: keyof Omit<ParsedInvoice, "warnings">) {
    if (!parsed?.[key] || !formRef.current) return;
    const value = String(parsed[key]);
    if (key === "currency") setCurrency(value);
    const el = formRef.current.querySelector(`[name="${key}"]`) as HTMLInputElement | HTMLSelectElement | null;
    if (el) {
      el.value = key === "amount" ? value.replace(".", ",") : value;
      el.classList.add("ring-2", "ring-amber-400");
    }
    setApplied((a) => ({ ...a, [key]: true }));
  }
  const applyAll = () => (Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[]).forEach((k) => parsed?.[k] && apply(k));

  const clientJobs = options.jobs.filter((j) => j.clientId === clientId && j.currency === currency);
  const fe = state?.fieldErrors ?? {};

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      {!invoice && (
        <Card className="p-4 lg:col-span-2">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold"><ScanText size={16} /> Factura original y lectura automática</h2>
          <p className="mb-3 text-xs text-muted">Arrastrá, elegí o pegá (Ctrl+V) la imagen o el PDF de la factura. Los datos detectados quedan pendientes de tu confirmación: nada se guarda hasta que presiones “Guardar factura”.</p>
          {existingFile ? (
            <p className="rounded-lg bg-surface-2 p-2 text-sm">Archivo del archivo documental: <strong>{existingFile.name}</strong></p>
          ) : (
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) pick(f);
              }}
              className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border bg-surface-2 px-4 py-6 text-center text-sm hover:border-accent"
            >
              <UploadCloud className="text-accent" />
              {file ? <span className="font-medium">{file.name}</span> : <span>Soltá aquí la factura, hacé clic para elegirla o pegala</span>}
              <input type="file" accept={ACCEPT_ATTR} className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
            </label>
          )}
          {file && kindOf(file.type) === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={URL.createObjectURL(file)} alt="Factura" className="mt-3 max-h-72 w-full rounded-lg border border-border object-contain" />
          )}
          {file && (
            <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg" onClick={() => { setFile(null); setParsed(null); setOcrState("idle"); }}>
              <X size={12} /> Quitar archivo
            </button>
          )}

          {ocrState !== "idle" && (
            <div className={cn("mt-3 rounded-lg p-3 text-sm", ocrState === "error" ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-surface-2")}>
              <p className="flex items-center gap-2">
                {ocrState === "reading" && <Loader2 size={14} className="animate-spin" />}
                {ocrMsg} {ocrState === "reading" && ocrProgress > 0 && `${ocrProgress}%`}
              </p>
            </div>
          )}

          {parsed && (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-800 dark:bg-amber-950/30">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">Datos detectados — pendientes de confirmación</p>
              <ul className="space-y-1 text-sm">
                {(Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[]).map((k) => {
                  const v = parsed[k];
                  const shown = !v ? null : k === "issueDate" || k === "dueDate" ? fmtDate(v as string) : k === "amount" ? money(v as string, parsed.currency ?? "ARS") : String(v);
                  return (
                    <li key={k} className="flex items-center justify-between gap-2">
                      <span className="text-muted">{FIELD_LABELS[k]}</span>
                      {v ? (
                        <span className="flex items-center gap-2">
                          <span className="font-medium">{shown}</span>
                          {applied[k] ? <CheckCircle2 size={14} className="text-emerald-600" /> : <button type="button" className="text-xs text-accent underline" onClick={() => apply(k)}>Aplicar</button>}
                        </span>
                      ) : (
                        <span className="text-xs italic text-muted">No legible / no encontrado</span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {parsed.warnings.map((w) => (
                <p key={w} className="mt-2 flex items-start gap-1 text-xs text-amber-800 dark:text-amber-300"><AlertTriangle size={12} className="mt-0.5 shrink-0" /> {w}</p>
              ))}
              <Button type="button" size="sm" variant="outline" className="mt-3" onClick={applyAll}>Aplicar todos los detectados</Button>
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-muted">Ver texto reconocido</summary>
                <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-surface p-2">{rawText}</pre>
              </details>
            </div>
          )}
        </Card>
      )}

      <Card className={cn("p-4 sm:p-6", invoice ? "lg:col-span-5" : "lg:col-span-3")}>
        <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
          {invoice && <input type="hidden" name="id" value={invoice.id} />}
          {existingFile && <input type="hidden" name="existingFileId" value={existingFile.id} />}
          <Field label="Cliente *" error={fe.clientId}>
            <Select name="clientId" value={clientId} required onChange={(e) => { setClientId(e.target.value); setSelected([]); }}>
              <option value="">— Elegir —</option>
              {options.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Número de factura *" error={fe.number}>
            <Input name="number" defaultValue={invoice?.number} required placeholder="00002-00000145" />
          </Field>
          <Field label="Fecha de emisión *" error={fe.issueDate}>
            <Input type="date" name="issueDate" defaultValue={invoice?.issueDate ?? today} required />
          </Field>
          <Field label="Fecha de vencimiento" error={fe.dueDate}>
            <Input type="date" name="dueDate" defaultValue={invoice?.dueDate ?? ""} />
          </Field>
          <Field label="Importe total *" error={fe.amount}>
            <Input name="amount" inputMode="decimal" defaultValue={invoice ? Number(invoice.amount).toString().replace(".", ",") : ""} required placeholder="0,00" />
          </Field>
          <Field label="Moneda">
            <Select name="currency" value={currency} onChange={(e) => { setCurrency(e.target.value); setSelected([]); }}>
              {CURRENCIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </Select>
          </Field>
          <Field label="Emisor (nombre)">
            <Input name="issuerName" defaultValue={invoice?.issuerName ?? ""} />
          </Field>
          <Field label="CUIT del emisor">
            <Input name="issuerCuit" defaultValue={invoice?.issuerCuit ?? ""} placeholder="20-12345678-9" />
          </Field>

          <fieldset className="rounded-lg border border-border p-3 sm:col-span-2">
            <legend className="px-1 text-xs font-medium text-muted">Trabajos incluidos en esta factura ({currency})</legend>
            {!clientId ? (
              <p className="text-sm text-muted">Elegí un cliente para ver sus trabajos.</p>
            ) : clientJobs.length === 0 ? (
              <p className="text-sm text-muted">Este cliente no tiene trabajos en {currency}.</p>
            ) : (
              <ul className="max-h-64 space-y-1 overflow-y-auto">
                {clientJobs.map((j) => {
                  const on = selected.includes(j.id);
                  return (
                    <li key={j.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <label className="flex min-w-0 flex-1 items-center gap-2">
                        <input type="checkbox" name="jobIds" value={j.id} checked={on} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, j.id] : s.filter((x) => x !== j.id)))} />
                        <span className="truncate"><span className="font-mono text-xs text-muted">{j.code}</span> {j.title}</span>
                        <span className="text-xs text-muted">({money(j.price, j.currency)})</span>
                      </label>
                      {on && selected.length > 1 && (
                        <input name={`jobAmount_${j.id}`} defaultValue={linkedAmounts[j.id] ? String(Number(linkedAmounts[j.id])).replace(".", ",") : ""} placeholder="Importe de este trabajo (opcional)" className="h-8 w-52 rounded border border-border bg-surface px-2 text-xs" />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted">Si la factura cubre varios trabajos podés indicar cuánto corresponde a cada uno; si no, se distribuye según el precio de cada trabajo.</p>
          </fieldset>

          <Field label="Observaciones" className="sm:col-span-2">
            <Textarea name="notes" defaultValue={invoice?.notes ?? ""} rows={2} />
          </Field>
          {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300 sm:col-span-2">{state.error}</p>}
          {uploadErr && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2">{uploadErr}</p>}
          <p className="text-xs text-muted sm:col-span-2">Registrar la factura no la marca como pagada. Los pagos se registran y confirman por separado.</p>
          <div className="flex gap-2 sm:col-span-2">
            <SubmitButton>{finishing ? "Guardando archivo…" : invoice ? "Guardar cambios" : "Guardar factura"}</SubmitButton>
            <LinkButton href={invoice ? `/finanzas/facturas/${invoice.id}` : "/finanzas"} variant="ghost">Cancelar</LinkButton>
          </div>
        </form>
      </Card>
    </div>
  );
}
