import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { clients, files, invoiceJobs, invoices, jobs, payments } from "@/db/schema";
import { getFinanceData, getPickerOptions } from "@/lib/data";
import { toFileCard, maxUploadMb } from "@/lib/files";
import { Card, CardHeader, LinkButton, PageHeader, Table, Th, Td, Empty } from "@/components/ui";
import { InvoiceBadge } from "@/components/status";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/client/forms";
import { Uploader } from "@/components/client/uploader";
import { FileGrid } from "@/components/client/file-viewer";
import { cancelInvoice, deleteInvoice, deletePayment } from "@/app/actions/finance";
import { PAYMENT_METHODS, labelOf } from "@/lib/constants";
import { fmtDate, fmtDateTime, money, todayAR } from "@/lib/utils";
import { Input } from "@/components/ui";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, id), isNull(invoices.deletedAt)));
  if (!inv) notFound();
  const [client] = await db.select().from(clients).where(eq(clients.id, inv.clientId));
  const fd = await getFinanceData(inv.clientId);
  const calc = fd.invoiceCalc.get(id)!;
  const links = await db.select().from(invoiceJobs).where(eq(invoiceJobs.invoiceId, id));
  const js = links.length ? await db.select().from(jobs).where(inArray(jobs.id, links.map((l) => l.jobId))) : [];
  const pays = await db.select().from(payments).where(and(eq(payments.invoiceId, id), isNull(payments.deletedAt))).orderBy(desc(payments.paidAt));
  const payIds = pays.map((p) => p.id);
  const fileRows = await db
    .select()
    .from(files)
    .where(and(isNull(files.deletedAt), eq(files.status, "ready"), payIds.length ? or(eq(files.invoiceId, id), inArray(files.paymentId, payIds)) : eq(files.invoiceId, id)))
    .orderBy(desc(files.createdAt));
  const options = await getPickerOptions();

  return (
    <>
      <PageHeader
        title={`Factura ${inv.number}`}
        subtitle={<><Link href={`/clientes/${client.id}`} className="hover:text-accent">{client.name}</Link> · emitida el {fmtDate(inv.issueDate)}</>}
        actions={
          <>
            {!inv.cancelled && calc.balance > 0 && <LinkButton href={`/finanzas/pagos/nuevo?factura=${inv.id}`}>Registrar pago</LinkButton>}
            <LinkButton href={`/finanzas/facturas/${inv.id}/editar`} variant="outline">Editar</LinkButton>
            <ConfirmAction action={deleteInvoice} fields={{ id: inv.id }} size="md" confirm={`¿Enviar la factura ${inv.number} a la papelera?`}>Eliminar</ConfirmAction>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 text-sm">
          <div className="mb-3 flex items-center justify-between"><span className="text-muted">Estado</span><InvoiceBadge s={calc.status} /></div>
          <dl className="space-y-1.5">
            <div className="flex justify-between"><dt className="text-muted">Importe</dt><dd className="font-semibold tabular-nums">{money(inv.amount, inv.currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Cobrado</dt><dd className="tabular-nums">{money(calc.paid, inv.currency)}</dd></div>
            <div className="flex justify-between border-t border-border pt-1.5"><dt>Saldo</dt><dd className="font-semibold tabular-nums">{money(calc.balance, inv.currency)}</dd></div>
            <div className="flex justify-between pt-2"><dt className="text-muted">Emisión</dt><dd>{fmtDate(inv.issueDate)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Vencimiento</dt><dd className={calc.overdue ? "font-semibold text-red-600" : ""}>{fmtDate(inv.dueDate)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Emisor</dt><dd>{inv.issuerName ?? "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">CUIT</dt><dd>{inv.issuerCuit ?? "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Registrada</dt><dd>{fmtDateTime(inv.createdAt)}</dd></div>
          </dl>
          {inv.notes && <p className="mt-3 whitespace-pre-wrap rounded bg-surface-2 p-2 text-muted">{inv.notes}</p>}
          <div className="mt-4 border-t border-border pt-3">
            {inv.cancelled ? (
              <>
                <p className="text-sm text-red-600">Anulada{inv.cancelledReason ? `: ${inv.cancelledReason}` : ""}</p>
                <ConfirmAction action={cancelInvoice} fields={{ id: inv.id, undo: "1" }} variant="outline" confirm="¿Revertir la anulación?">Revertir anulación</ConfirmAction>
              </>
            ) : (
              <ActionForm action={cancelInvoice} className="flex gap-2">
                <input type="hidden" name="id" value={inv.id} />
                <Input name="reason" placeholder="Motivo de anulación" className="h-8 text-xs" />
                <SubmitButton variant="outline" size="sm" confirm={`¿Anular la factura ${inv.number}? Su saldo dejará de contarse como pendiente.`}>Anular</SubmitButton>
              </ActionForm>
            )}
          </div>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Trabajos incluidos" />
            {js.length === 0 ? <Empty title="La factura no está asociada a trabajos" /> : (
              <Table>
                <thead><tr><Th>Trabajo</Th><Th className="text-right">Porción</Th><Th className="text-right">Precio</Th></tr></thead>
                <tbody>
                  {js.map((j) => {
                    const l = links.find((x) => x.jobId === j.id)!;
                    return (
                      <tr key={j.id}>
                        <Td><Link className="text-accent" href={`/produccion/${j.id}`}><span className="font-mono text-xs">{j.code}</span> {j.title}</Link></Td>
                        <Td className="text-right tabular-nums">{l.amount ? money(l.amount, inv.currency) : links.length === 1 ? money(inv.amount, inv.currency) : "según precio"}</Td>
                        <Td className="text-right tabular-nums">{money(j.price, j.currency)}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Pagos confirmados" />
            {pays.length === 0 ? <Empty title="Sin pagos registrados" /> : (
              <Table>
                <thead><tr><Th>Fecha</Th><Th>Método</Th><Th>Referencia</Th><Th className="text-right">Importe</Th><Th /></tr></thead>
                <tbody>
                  {pays.map((p) => (
                    <tr key={p.id}>
                      <Td><Link href={`/finanzas/pagos/${p.id}`} className="text-accent">{fmtDate(p.paidAt)}</Link></Td>
                      <Td>{labelOf(PAYMENT_METHODS, p.method)}</Td>
                      <Td className="text-xs">{p.reference ?? "—"}</Td>
                      <Td className="text-right tabular-nums">{money(p.amount, p.currency)}</Td>
                      <Td className="text-right"><ConfirmAction action={deletePayment} fields={{ id: p.id }} variant="ghost" confirm="¿Enviar este pago a la papelera? El saldo se recalculará.">✕</ConfirmAction></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Documentación (factura original y comprobantes)" />
            <div className="space-y-4 p-4">
              <Uploader hideAssociation compact today={todayAR()} maxMb={maxUploadMb()} defaultCategory="factura_emitida" fixed={{ invoiceId: inv.id, clientId: inv.clientId }} title="Adjuntar la factura original u otros documentos" />
              <FileGrid files={fileRows.map((f) => toFileCard(f))} options={options} />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
