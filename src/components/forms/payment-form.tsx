"use client";
import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import type { Payment } from "@/db/schema";
import type { PickerOptions } from "@/lib/data";
import { CURRENCIES, PAYMENT_METHODS } from "@/lib/constants";
import { Card, Field, Input, Select, Textarea, LinkButton } from "@/components/ui";
import { SubmitButton } from "@/components/client/forms";
import { savePayment } from "@/app/actions/finance";
import { ACCEPT_ATTR, validateFileName } from "@/lib/file-types";
import { humanSize, money } from "@/lib/utils";

export type OpenInvoice = { id: string; number: string; clientId: string; currency: string; balance: number; jobIds: string[] };

async function uploadReceipt(file: File, paymentId: string, clientId: string, documentDate: string, jobId: string | null) {
  const meta = { name: file.name, size: file.size, category: "comprobante_pago", paymentId, clientId, jobId, documentDate, description: "Comprobante de pago", addToHistory: false };
  const json = JSON.stringify(meta);
  const r = await fetch("/api/upload", {
    method: "PUT",
    headers: { "x-file-meta": btoa(String.fromCharCode(...new TextEncoder().encode(json))), "Content-Type": "application/octet-stream" },
    body: file,
  });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Error al subir el comprobante");
}

export function PaymentForm({
  options,
  invoices,
  payment,
  defaults,
  today,
}: {
  options: PickerOptions;
  invoices: OpenInvoice[];
  payment?: Payment;
  defaults?: { clientId?: string; invoiceId?: string; jobId?: string };
  today: string;
}) {
  const router = useRouter();
  const defJob = options.jobs.find((j) => j.id === defaults?.jobId);
  const defInv = invoices.find((i) => i.id === defaults?.invoiceId);
  const [clientId, setClientId] = React.useState(payment?.clientId ?? defaults?.clientId ?? defInv?.clientId ?? defJob?.clientId ?? "");
  const [invoiceId, setInvoiceId] = React.useState(payment?.invoiceId ?? defInv?.id ?? "");
  const [jobId, setJobId] = React.useState(payment?.jobId ?? defJob?.id ?? "");
  const inv = invoices.find((i) => i.id === invoiceId);
  const [currency, setCurrency] = React.useState<string>(payment?.currency ?? inv?.currency ?? defJob?.currency ?? "ARS");
  const [amount, setAmount] = React.useState(payment ? String(Number(payment.amount)).replace(".", ",") : inv ? String(inv.balance).replace(".", ",") : "");
  const [receipts, setReceipts] = React.useState<File[]>([]);
  const [err, setErr] = React.useState<string | null>(null);
  const [state, action] = useActionState(savePayment, null);
  const formRef = React.useRef<HTMLFormElement>(null);

  React.useEffect(() => {
    if (!state?.ok || !state.id) return;
    (async () => {
      try {
        const date = (formRef.current?.querySelector('[name="paidAt"]') as HTMLInputElement)?.value || today;
        for (const f of receipts) await uploadReceipt(f, state.id!, clientId, date, jobId || null);
        router.push(`/finanzas/pagos/${state.id}`);
      } catch (e) {
        setErr(`El pago se guardó, pero hubo un problema con el comprobante: ${(e as Error).message}. Adjuntalo desde la ficha del pago.`);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const clientInvoices = invoices.filter((i) => i.clientId === clientId && (i.balance > 0 || i.id === payment?.invoiceId));
  const jobs = options.jobs.filter((j) => j.clientId === clientId && (!inv || !inv.jobIds.length || inv.jobIds.includes(j.id)));
  const fe = state?.fieldErrors ?? {};

  return (
    <Card className="p-4 sm:p-6">
      <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
        {payment && <input type="hidden" name="id" value={payment.id} />}
        <Field label="Cliente *" error={fe.clientId}>
          <Select name="clientId" value={clientId} required onChange={(e) => { setClientId(e.target.value); setInvoiceId(""); setJobId(""); }}>
            <option value="">— Elegir —</option>
            {options.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Factura (opcional)" hint="Solo facturas con saldo pendiente">
          <Select
            name="invoiceId"
            value={invoiceId}
            disabled={!clientId}
            onChange={(e) => {
              setInvoiceId(e.target.value);
              const i = invoices.find((x) => x.id === e.target.value);
              if (i) {
                setCurrency(i.currency);
                setAmount(String(i.balance).replace(".", ","));
                if (jobId && i.jobIds.length && !i.jobIds.includes(jobId)) setJobId("");
              }
            }}
          >
            <option value="">— Sin factura —</option>
            {clientInvoices.map((i) => <option key={i.id} value={i.id}>{i.number} · saldo {money(i.balance, i.currency)}</option>)}
          </Select>
        </Field>
        <Field label="Trabajo (opcional)" hint={inv && !jobId ? "Si no elegís trabajo, el pago se distribuye entre los trabajos de la factura" : undefined}>
          <Select
            name="jobId"
            value={jobId}
            disabled={!clientId}
            onChange={(e) => {
              setJobId(e.target.value);
              const j = options.jobs.find((x) => x.id === e.target.value);
              if (j && !inv) setCurrency(j.currency);
            }}
          >
            <option value="">— Sin trabajo específico —</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.code} · {j.title}</option>)}
          </Select>
        </Field>
        <Field label="Fecha de pago *" error={fe.paidAt}>
          <Input type="date" name="paidAt" defaultValue={payment?.paidAt ?? today} max={today} required />
        </Field>
        <Field label="Importe *" error={fe.amount}>
          <Input name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="0,00" />
        </Field>
        <Field label="Moneda">
          <Select name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!inv}>
            {CURRENCIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </Select>
          {inv && <input type="hidden" name="currency" value={currency} />}
        </Field>
        <Field label="Método de pago">
          <Select name="method" defaultValue={payment?.method ?? "transferencia"}>
            {PAYMENT_METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </Select>
        </Field>
        <Field label="Referencia / N° de operación">
          <Input name="reference" defaultValue={payment?.reference ?? ""} />
        </Field>
        <Field label="Observaciones" className="sm:col-span-2">
          <Textarea name="notes" rows={2} defaultValue={payment?.notes ?? ""} />
        </Field>
        {!payment && (
          <Field label="Comprobante(s) de pago" className="sm:col-span-2" hint="Captura de la transferencia, PDF del banco, etc. Adjuntarlo no confirma el pago por sí solo.">
            <input
              type="file"
              multiple
              accept={ACCEPT_ATTR}
              className="block w-full text-sm"
              onChange={(e) => {
                const fs = Array.from(e.target.files ?? []).filter((f) => validateFileName(f.name).ok);
                setReceipts(fs);
              }}
            />
            {receipts.length > 0 && <p className="mt-1 text-xs text-muted">{receipts.map((f) => `${f.name} (${humanSize(f.size)})`).join(" · ")}</p>}
          </Field>
        )}
        <label className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40 sm:col-span-2">
          <input type="checkbox" name="confirmed" required className="mt-0.5" defaultChecked={!!payment} />
          <span>
            <strong>Confirmo que este pago fue efectivamente recibido.</strong> El saldo de la factura y del trabajo se actualizará con este importe.
          </span>
        </label>
        {(state?.error || err) && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300 sm:col-span-2">{state?.error ?? err}</p>}
        <div className="flex gap-2 sm:col-span-2">
          <SubmitButton>{payment ? "Guardar cambios" : "Registrar pago"}</SubmitButton>
          <LinkButton href="/finanzas?tab=pagos" variant="ghost">Cancelar</LinkButton>
        </div>
      </form>
    </Card>
  );
}
