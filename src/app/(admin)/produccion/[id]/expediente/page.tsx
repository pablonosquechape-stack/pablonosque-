import { notFound } from "next/navigation";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { clients, files, invoiceJobs, invoices, jobEvents, jobs, payments, projects, users } from "@/db/schema";
import { getFinanceData } from "@/lib/data";
import { PrintButton } from "@/components/client/print-button";
import { APPROVAL_STATUSES, CONTENT_TYPES, EVENT_TYPES, FILE_CATEGORIES, JOB_BILLING_STATUSES, JOB_DATE_FIELDS, PAYMENT_METHODS, PRODUCTION_STATUSES, labelOf } from "@/lib/constants";
import { fmtDate, fmtDateTime, humanSize, money } from "@/lib/utils";

export const metadata = { title: "Expediente" };

/** Expediente probatorio: toda la trazabilidad del trabajo en un documento imprimible. */
export default async function Dossier({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [j] = await db.select().from(jobs).where(eq(jobs.id, id));
  if (!j) notFound();
  const [c] = await db.select().from(clients).where(eq(clients.id, j.clientId));
  const [p] = await db.select().from(projects).where(eq(projects.id, j.projectId));
  const evs = await db.select().from(jobEvents).where(eq(jobEvents.jobId, id)).orderBy(asc(jobEvents.occurredAt));
  const us = new Map((await db.select({ id: users.id, name: users.name }).from(users)).map((u) => [u.id, u.name]));
  const invIds = (await db.select().from(invoiceJobs).where(eq(invoiceJobs.jobId, id))).map((l) => l.invoiceId);
  const invs = invIds.length ? await db.select().from(invoices).where(and(inArray(invoices.id, invIds), isNull(invoices.deletedAt))) : [];
  const pays = await db.select().from(payments).where(and(isNull(payments.deletedAt), invIds.length ? or(eq(payments.jobId, id), inArray(payments.invoiceId, invIds)) : eq(payments.jobId, id))).orderBy(asc(payments.paidAt));
  const payIds = pays.map((x) => x.id);
  const fs = await db
    .select()
    .from(files)
    .where(and(isNull(files.deletedAt), eq(files.status, "ready"), or(eq(files.jobId, id), invIds.length ? inArray(files.invoiceId, invIds) : undefined, payIds.length ? inArray(files.paymentId, payIds) : undefined)))
    .orderBy(asc(files.documentDate));
  const fd = await getFinanceData(j.clientId);
  const calc = fd.jobCalc.get(id)!;
  const fileName = new Map(fs.map((f) => [f.eventId, f.originalName]));

  const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-2 mt-6 border-b-2 border-[#0f2a4a] pb-1 text-base font-semibold text-[#0f2a4a] dark:border-sky-400 dark:text-sky-300">{children}</h2>;
  const cell = "border border-slate-300 px-2 py-1 align-top dark:border-slate-700";

  return (
    <div className="mx-auto max-w-4xl bg-surface p-6 text-sm print:max-w-none print:p-0">
      <div className="no-print mb-4 flex justify-end"><PrintButton /></div>
      <header className="flex items-start justify-between border-b border-border pb-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted">Expediente de trabajo audiovisual</p>
          <h1 className="text-xl font-bold">{j.title}</h1>
          <p className="font-mono text-sm">{j.code}</p>
        </div>
        <div className="text-right text-xs text-muted">
          <p>Generado: {fmtDateTime(new Date())}</p>
          <p>Audiovisual Manager Pro</p>
        </div>
      </header>

      <H>Datos generales</H>
      <table className="w-full border-collapse text-xs">
        <tbody>
          <tr><td className={cell}>Cliente</td><td className={cell}>{c.name}{c.tradeName ? ` (${c.tradeName})` : ""}</td><td className={cell}>Proyecto / canal</td><td className={cell}>{p?.name}</td></tr>
          <tr><td className={cell}>Tipo de contenido</td><td className={cell}>{labelOf(CONTENT_TYPES, j.contentType)}</td><td className={cell}>Precio acordado</td><td className={cell}>{money(j.price, j.currency)}</td></tr>
          <tr><td className={cell}>Estado de producción</td><td className={cell}>{labelOf(PRODUCTION_STATUSES, j.productionStatus)}</td><td className={cell}>Estado de aprobación</td><td className={cell}>{labelOf(APPROVAL_STATUSES, j.approvalStatus)}</td></tr>
          <tr><td className={cell}>Estado de pago</td><td className={cell}>{labelOf(JOB_BILLING_STATUSES, calc.status)}</td><td className={cell}>Cobrado / saldo</td><td className={cell}>{money(calc.paid, j.currency)} / {money(calc.balance, j.currency)}</td></tr>
          {j.description && <tr><td className={cell}>Descripción</td><td className={cell} colSpan={3}>{j.description}</td></tr>}
        </tbody>
      </table>

      <H>Fechas</H>
      <table className="w-full border-collapse text-xs">
        <tbody>
          {[{ label: "Entrega comprometida", v: j.dueDate }, ...JOB_DATE_FIELDS.map((f) => ({ label: f.label, v: j[f.field] as string | null }))].reduce<{ label: string; v: string | null }[][]>((rows, it, i) => (i % 2 ? rows[rows.length - 1].push(it) : rows.push([it]), rows), []).map((pair, i) => (
            <tr key={i}>{pair.map((it) => [<td key={it.label} className={cell}>{it.label}</td>, <td key={it.label + "v"} className={cell}>{fmtDate(it.v)}</td>])}</tr>
          ))}
        </tbody>
      </table>

      <H>Historial cronológico ({evs.length} registros)</H>
      <table className="w-full border-collapse text-xs">
        <thead><tr className="bg-slate-100 dark:bg-slate-800"><th className={cell}>Fecha y hora</th><th className={cell}>Acontecimiento</th><th className={cell}>Detalle</th><th className={cell}>Registrado por / el</th></tr></thead>
        <tbody>
          {evs.map((e) => (
            <tr key={e.id}>
              <td className={`${cell} whitespace-nowrap`}>{fmtDateTime(e.occurredAt)}</td>
              <td className={cell}>{labelOf(EVENT_TYPES, e.type)}</td>
              <td className={cell}>{e.description}{e.notes ? ` — ${e.notes}` : ""}{e.externalUrl ? ` · ${e.externalUrl}` : ""}{fileName.get(e.id) ? ` · Adjunto: ${fileName.get(e.id)}` : ""}</td>
              <td className={cell}>{e.createdBy ? us.get(e.createdBy) : "Sistema"} · {fmtDateTime(e.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <H>Facturas y pagos</H>
      {invs.length === 0 && pays.length === 0 ? <p className="text-muted">Sin facturas ni pagos registrados.</p> : (
        <table className="w-full border-collapse text-xs">
          <thead><tr className="bg-slate-100 dark:bg-slate-800"><th className={cell}>Tipo</th><th className={cell}>Fecha</th><th className={cell}>Número / método</th><th className={cell}>Importe</th></tr></thead>
          <tbody>
            {invs.map((i) => <tr key={i.id}><td className={cell}>Factura{i.cancelled ? " (anulada)" : ""}</td><td className={cell}>{fmtDate(i.issueDate)}</td><td className={cell}>{i.number}</td><td className={cell}>{money(i.amount, i.currency)}</td></tr>)}
            {pays.map((x) => <tr key={x.id}><td className={cell}>Pago confirmado</td><td className={cell}>{fmtDate(x.paidAt)}</td><td className={cell}>{labelOf(PAYMENT_METHODS, x.method)}{x.reference ? ` · ${x.reference}` : ""}</td><td className={cell}>{money(x.amount, x.currency)}</td></tr>)}
          </tbody>
        </table>
      )}

      <H>Documentos y evidencias ({fs.length})</H>
      <p className="mb-2 text-xs text-muted">La huella SHA-256 identifica de forma única cada archivo original: cualquier modificación del archivo produce una huella distinta.</p>
      <table className="w-full border-collapse text-xs">
        <thead><tr className="bg-slate-100 dark:bg-slate-800"><th className={cell}>Archivo</th><th className={cell}>Categoría</th><th className={cell}>Fecha doc. / carga</th><th className={cell}>Tamaño</th><th className={cell}>SHA-256</th></tr></thead>
        <tbody>
          {fs.map((f) => (
            <tr key={f.id}>
              <td className={cell}>{f.originalName}{f.description ? <span className="block text-muted">{f.description}</span> : null}</td>
              <td className={cell}>{labelOf(FILE_CATEGORIES, f.category)}</td>
              <td className={`${cell} whitespace-nowrap`}>{fmtDate(f.documentDate)} / {fmtDateTime(f.createdAt)}</td>
              <td className={cell}>{humanSize(f.sizeBytes)}</td>
              <td className={`${cell} break-all font-mono text-[9px]`}>{f.sha256}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
