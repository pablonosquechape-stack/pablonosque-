import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, files, invoices, jobs, payments } from "@/db/schema";
import { getPickerOptions } from "@/lib/data";
import { toFileCard, maxUploadMb } from "@/lib/files";
import { Card, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { ConfirmAction } from "@/components/client/forms";
import { Uploader } from "@/components/client/uploader";
import { FileGrid } from "@/components/client/file-viewer";
import { deletePayment } from "@/app/actions/finance";
import { PAYMENT_METHODS, labelOf } from "@/lib/constants";
import { fmtDate, fmtDateTime, money } from "@/lib/utils";

export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [p] = await db.select().from(payments).where(and(eq(payments.id, id), isNull(payments.deletedAt)));
  if (!p) notFound();
  const [client] = await db.select().from(clients).where(eq(clients.id, p.clientId));
  const [inv] = p.invoiceId ? await db.select().from(invoices).where(eq(invoices.id, p.invoiceId)) : [];
  const [job] = p.jobId ? await db.select().from(jobs).where(eq(jobs.id, p.jobId)) : [];
  const fs = await db.select().from(files).where(and(eq(files.paymentId, id), isNull(files.deletedAt), eq(files.status, "ready")));
  return (
    <>
      <PageHeader
        title={`Pago de ${money(p.amount, p.currency)}`}
        subtitle={`${client.name} · ${fmtDate(p.paidAt)}`}
        actions={
          <>
            <LinkButton href={`/finanzas/pagos/${p.id}/editar`} variant="outline">Editar</LinkButton>
            <ConfirmAction action={deletePayment} fields={{ id: p.id }} size="md" confirm="¿Enviar este pago a la papelera? Los saldos se recalcularán.">Eliminar</ConfirmAction>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 text-sm">
          <dl className="space-y-1.5">
            <div className="flex justify-between"><dt className="text-muted">Importe</dt><dd className="font-semibold">{money(p.amount, p.currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Fecha de pago</dt><dd>{fmtDate(p.paidAt)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Método</dt><dd>{labelOf(PAYMENT_METHODS, p.method)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Referencia</dt><dd>{p.reference ?? "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Factura</dt><dd>{inv ? <Link className="text-accent" href={`/finanzas/facturas/${inv.id}`}>{inv.number}</Link> : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Trabajo</dt><dd>{job ? <Link className="text-accent" href={`/produccion/${job.id}`}>{job.code}</Link> : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Registrado</dt><dd>{fmtDateTime(p.createdAt)}</dd></div>
          </dl>
          {p.notes && <p className="mt-3 whitespace-pre-wrap rounded bg-surface-2 p-2 text-muted">{p.notes}</p>}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Comprobantes" subtitle={fs.length ? undefined : "Este pago todavía no tiene comprobante adjunto"} />
          <div className="space-y-4 p-4">
            <Uploader hideAssociation compact today={p.paidAt} maxMb={maxUploadMb()} defaultCategory="comprobante_pago" fixed={{ paymentId: p.id, clientId: p.clientId, jobId: p.jobId, addToHistory: false }} title="Adjuntar comprobante de pago" />
            <FileGrid files={fs.map((f) => toFileCard(f))} options={await getPickerOptions()} />
          </div>
        </Card>
      </div>
    </>
  );
}
