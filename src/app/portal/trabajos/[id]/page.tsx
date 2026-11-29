import { notFound } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, files, jobEvents, jobs, projects } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getFinanceData } from "@/lib/data";
import { toFileCard } from "@/lib/files";
import { Card, CardHeader, PageHeader, Textarea } from "@/components/ui";
import { ApprovalBadge, BillingBadge, ProductionBadge } from "@/components/status";
import { Timeline } from "@/components/timeline";
import { FileGrid } from "@/components/client/file-viewer";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { clientFeedback } from "@/app/actions/portal";
import { JOB_DATE_FIELDS } from "@/lib/constants";
import { fmtDate, money } from "@/lib/utils";

export default async function PortalJob({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  // Aislamiento: el trabajo debe pertenecer al cliente del usuario
  const [j] = await db.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.clientId, u.clientId!), isNull(jobs.deletedAt)));
  if (!j) notFound();
  const [c] = await db.select().from(clients).where(eq(clients.id, u.clientId!));
  const [p] = await db.select().from(projects).where(eq(projects.id, j.projectId));
  const evs = await db.select().from(jobEvents).where(and(eq(jobEvents.jobId, id), eq(jobEvents.visibleToClient, true))).orderBy(desc(jobEvents.occurredAt));
  const fs = await db.select().from(files).where(and(eq(files.jobId, id), eq(files.clientId, u.clientId!), eq(files.visibleToClient, true), isNull(files.deletedAt), eq(files.status, "ready")));
  const fd = await getFinanceData(u.clientId!);
  const calc = fd.jobCalc.get(id)!;
  // En el portal no se muestran notas internas: solo hitos visibles para el cliente
  const CLIENT_TYPES = ["comentario_cliente", "aprobacion_cliente", "correcciones"];
  const publicEvents = evs.map((e) => ({ ...e, notes: CLIENT_TYPES.includes(e.type) || !["cambio_estado", "cambio_aprobacion", "archivo_adjunto"].includes(e.type) ? e.notes : null }));

  return (
    <>
      <PageHeader title={j.title} subtitle={`${j.code} · ${p?.name}`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
            <div><p className="text-xs text-muted">Producción</p><ProductionBadge s={j.productionStatus} /></div>
            <div><p className="text-xs text-muted">Aprobación</p><ApprovalBadge s={j.approvalStatus} /></div>
            <div><p className="text-xs text-muted">Pago</p><BillingBadge s={calc.status} /><p className="mt-1 text-xs text-muted">Saldo {money(calc.balance, j.currency)}</p></div>
          </Card>
          {j.description && <Card className="p-4 text-sm whitespace-pre-wrap">{j.description}</Card>}
          <Card>
            <CardHeader title="Historial" />
            <div className="p-4"><Timeline events={publicEvents} files={fs} users={new Map()} showAuthor={false} /></div>
          </Card>
          <Card>
            <CardHeader title="Archivos compartidos" />
            <div className="p-4"><FileGrid files={fs.map((f) => toFileCard(f))} readOnly /></div>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Fechas" />
            <dl className="space-y-1 p-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Entrega prevista</dt><dd>{fmtDate(j.dueDate)}</dd></div>
              {JOB_DATE_FIELDS.filter((f) => j[f.field]).map((f) => (
                <div key={f.field} className="flex justify-between"><dt className="text-muted">{f.label}</dt><dd>{fmtDate(j[f.field] as string)}</dd></div>
              ))}
            </dl>
          </Card>
          {c.portalCanApprove && (
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Aprobación</h3>
              <ActionForm action={clientFeedback} className="space-y-2">
                <input type="hidden" name="jobId" value={j.id} />
                <input type="hidden" name="kind" value="aprobacion" />
                <Textarea name="body" rows={2} placeholder="Comentario opcional" />
                <SubmitButton className="w-full" confirm="¿Confirmás la aprobación de este trabajo?">Aprobar trabajo</SubmitButton>
              </ActionForm>
              <ActionForm action={clientFeedback} className="mt-4 space-y-2 border-t border-border pt-3">
                <input type="hidden" name="jobId" value={j.id} />
                <input type="hidden" name="kind" value="correcciones" />
                <Textarea name="body" rows={3} placeholder="Describí las correcciones" required />
                <SubmitButton variant="outline" className="w-full">Pedir correcciones</SubmitButton>
              </ActionForm>
            </Card>
          )}
          {c.portalCanComment && (
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Dejar un comentario</h3>
              <ActionForm action={clientFeedback} resetOnSuccess className="space-y-2">
                <input type="hidden" name="jobId" value={j.id} />
                <input type="hidden" name="kind" value="comentario" />
                <Textarea name="body" rows={3} required />
                <SubmitButton variant="secondary" className="w-full">Enviar comentario</SubmitButton>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
