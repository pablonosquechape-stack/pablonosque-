import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, files, invoiceJobs, invoices, jobEvents, jobs, payments, projects, users } from "@/db/schema";
import { getFinanceData, getPickerOptions } from "@/lib/data";
import { toFileCard, maxUploadMb } from "@/lib/files";
import { Card, CardHeader, LinkButton, PageHeader, Table, Th, Td } from "@/components/ui";
import { ApprovalBadge, BillingBadge, InvoiceBadge, ProductionBadge } from "@/components/status";
import { ConfirmAction } from "@/components/client/forms";
import { StatusChanger, EventComposer } from "@/components/client/job-panels";
import { Uploader } from "@/components/client/uploader";
import { FileGrid } from "@/components/client/file-viewer";
import { Timeline } from "@/components/timeline";
import { deleteJob } from "@/app/actions/jobs";
import { CONTENT_TYPES, JOB_DATE_FIELDS, PAYMENT_METHODS, labelOf } from "@/lib/constants";
import { fmtDate, fmtDateTime, money, nowLocalInputAR, todayAR } from "@/lib/utils";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [j] = await db.select().from(jobs).where(and(eq(jobs.id, id), isNull(jobs.deletedAt)));
  if (!j) notFound();
  const [client] = await db.select().from(clients).where(eq(clients.id, j.clientId));
  const [project] = await db.select().from(projects).where(eq(projects.id, j.projectId));
  const events = await db.select().from(jobEvents).where(eq(jobEvents.jobId, id)).orderBy(desc(jobEvents.occurredAt), desc(jobEvents.createdAt));
  const fileRows = await db.select().from(files).where(and(eq(files.jobId, id), isNull(files.deletedAt), eq(files.status, "ready"))).orderBy(desc(files.createdAt));
  const us = await db.select({ id: users.id, name: users.name }).from(users);
  const unames = new Map(us.map((u) => [u.id, u.name]));
  const fd = await getFinanceData(j.clientId);
  const calc = fd.jobCalc.get(id)!;
  const invIds = (await db.select({ id: invoiceJobs.invoiceId }).from(invoiceJobs).where(eq(invoiceJobs.jobId, id))).map((r) => r.id);
  const invs = invIds.length ? await db.select().from(invoices).where(and(inArray(invoices.id, invIds), isNull(invoices.deletedAt))).orderBy(asc(invoices.issueDate)) : [];
  const pays = await db
    .select()
    .from(payments)
    .where(and(isNull(payments.deletedAt), invIds.length ? inArray(payments.invoiceId, invIds) : eq(payments.jobId, id)))
    .orderBy(asc(payments.paidAt));
  const directPays = invIds.length ? await db.select().from(payments).where(and(isNull(payments.deletedAt), eq(payments.jobId, id))) : [];
  const allPays = [...new Map([...pays, ...directPays].map((p) => [p.id, p])).values()];
  const options = await getPickerOptions();
  const cards = fileRows.map((f) => toFileCard(f));

  return (
    <>
      <PageHeader
        title={j.title}
        subtitle={
          <>
            <span className="font-mono">{j.code}</span> · <Link href={`/clientes/${client.id}`} className="hover:text-accent">{client.name}</Link> · {project?.name} · {labelOf(CONTENT_TYPES, j.contentType)}
          </>
        }
        actions={
          <>
            <LinkButton href={`/produccion/${j.id}/editar`}>Editar ficha</LinkButton>
            <LinkButton href={`/finanzas/facturas/nueva?trabajo=${j.id}`} variant="outline">Registrar factura</LinkButton>
            <LinkButton href={`/finanzas/pagos/nuevo?trabajo=${j.id}`} variant="outline">Registrar pago</LinkButton>
            <LinkButton href={`/produccion/${j.id}/expediente`} variant="outline" target="_blank">Expediente imprimible</LinkButton>
            <ConfirmAction action={deleteJob} fields={{ id: j.id }} size="md" confirm={`¿Enviar a la papelera ${j.code}? El historial y los archivos se conservan y podés restaurarlo.`}>
              Eliminar
            </ConfirmAction>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted">Producción</p>
                <ProductionBadge s={j.productionStatus} />
                <p className="mt-1 text-[11px] text-muted">desde {fmtDateTime(j.productionStatusSince)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Aprobación</p>
                <ApprovalBadge s={j.approvalStatus} />
                <p className="mt-1 text-[11px] text-muted">desde {fmtDateTime(j.approvalStatusSince)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Pago</p>
                <BillingBadge s={calc.status} />
                <p className="mt-1 text-[11px] text-muted">
                  Cobrado {money(calc.paid, j.currency)} de {money(calc.price, j.currency)}
                </p>
              </div>
            </div>
            {j.description && <p className="whitespace-pre-wrap border-t border-border px-4 py-3 text-sm">{j.description}</p>}
          </Card>

          <Card>
            <CardHeader title="Fechas del trabajo" />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted">Entrega comprometida</dt>
                <dd className={j.dueDate && j.dueDate < todayAR() && !j.finalDeliveryAt ? "font-semibold text-red-600" : ""}>{fmtDate(j.dueDate)}</dd>
              </div>
              {JOB_DATE_FIELDS.map((f) => (
                <div key={f.field}>
                  <dt className="text-xs text-muted">{f.label}</dt>
                  <dd className="tabular-nums">{fmtDate(j[f.field] as string | null)}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardHeader title="HISTORIAL Y EVIDENCIAS" subtitle="Línea cronológica inalterable: los cambios agregan registros, nunca borran los anteriores." action={<EventComposer jobId={j.id} now={nowLocalInputAR()} today={todayAR()} maxMb={maxUploadMb()} />} />
            <div className="p-4">
              <Timeline events={events} files={fileRows} users={unames} />
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="mb-3 text-sm font-semibold">Cambiar estados</h3>
            <StatusChanger jobId={j.id} production={j.productionStatus} approval={j.approvalStatus} />
          </Card>

          <Card>
            <CardHeader title="Finanzas del trabajo" />
            <div className="space-y-1 p-4 text-sm">
              <p className="flex justify-between"><span className="text-muted">Precio acordado</span><span className="tabular-nums">{money(calc.price, j.currency)}</span></p>
              <p className="flex justify-between"><span className="text-muted">Facturado</span><span className="tabular-nums">{money(calc.invoiced, j.currency)}</span></p>
              <p className="flex justify-between"><span className="text-muted">Cobrado</span><span className="tabular-nums">{money(calc.paid, j.currency)}</span></p>
              <p className="flex justify-between border-t border-border pt-1 font-semibold"><span>Saldo</span><span className="tabular-nums">{money(calc.balance, j.currency)}</span></p>
            </div>
            {invs.length > 0 && (
              <Table>
                <thead><tr><Th>Factura</Th><Th>Estado</Th><Th className="text-right">Importe</Th></tr></thead>
                <tbody>
                  {invs.map((i) => (
                    <tr key={i.id}>
                      <Td><Link href={`/finanzas/facturas/${i.id}`} className="text-accent">{i.number}</Link><p className="text-xs text-muted">{fmtDate(i.issueDate)}</p></Td>
                      <Td><InvoiceBadge s={fd.invoiceCalc.get(i.id)?.status ?? "facturado"} /></Td>
                      <Td className="text-right tabular-nums">{money(i.amount, i.currency)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {allPays.length > 0 && (
              <Table>
                <thead><tr><Th>Pago</Th><Th>Método</Th><Th className="text-right">Importe</Th></tr></thead>
                <tbody>
                  {allPays.map((p) => (
                    <tr key={p.id}>
                      <Td className="tabular-nums"><Link href={`/finanzas/pagos/${p.id}`} className="text-accent">{fmtDate(p.paidAt)}</Link></Td>
                      <Td className="text-xs">{labelOf(PAYMENT_METHODS, p.method)}{p.invoiceId && !p.jobId ? " (de factura)" : ""}</Td>
                      <Td className="text-right tabular-nums">{money(p.amount, p.currency)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          {j.notes && (
            <Card className="p-4">
              <h3 className="mb-1 text-sm font-semibold">Observaciones</h3>
              <p className="whitespace-pre-wrap text-sm text-muted">{j.notes}</p>
            </Card>
          )}
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader title={`Archivos del expediente (${cards.length})`} />
        <div className="space-y-4 p-4">
          <Uploader hideAssociation compact today={todayAR()} maxMb={maxUploadMb()} fixed={{ jobId: j.id }} title="Arrastrá o pegá aquí archivos para este trabajo" />
          <FileGrid files={cards} options={options} />
        </div>
      </Card>
    </>
  );
}
