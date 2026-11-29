import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { ExternalLink, Mail, Phone, User } from "lucide-react";
import { db } from "@/db";
import { clients, projects, users } from "@/db/schema";
import { getFinanceData } from "@/lib/data";
import { invoiceTotals } from "@/lib/finance";
import { Badge, Card, CardHeader, LinkButton, PageHeader, Stat, Table, Td, Th, Empty } from "@/components/ui";
import { ConfirmAction } from "@/components/client/forms";
import { ProjectModal } from "@/components/forms/project-modal";
import { JobsTable } from "@/components/jobs-table";
import { MoneyTotals } from "@/components/money";
import { deleteClient, deleteProject } from "@/app/actions/clients";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c] = await db.select().from(clients).where(and(eq(clients.id, id), isNull(clients.deletedAt)));
  if (!c) notFound();
  const ps = await db.select().from(projects).where(and(eq(projects.clientId, id), isNull(projects.deletedAt)));
  const portalUsers = await db.select({ id: users.id, email: users.email, active: users.active }).from(users).where(eq(users.clientId, id));
  const fd = await getFinanceData(id);
  const tot = invoiceTotals(fd.invoices, fd.invoiceCalc);
  const pnames = new Map(ps.map((p) => [p.id, p.name]));

  return (
    <>
      <PageHeader
        title={c.name}
        subtitle={c.tradeName ?? undefined}
        actions={
          <>
            <LinkButton href={`/produccion/nuevo?cliente=${c.id}`}>Nuevo trabajo</LinkButton>
            <LinkButton href={`/informes?cliente=${c.id}`} variant="outline">Informe</LinkButton>
            <LinkButton href={`/clientes/${c.id}/editar`} variant="outline">Editar</LinkButton>
            <ConfirmAction action={deleteClient} fields={{ id: c.id }} confirm={`¿Enviar a la papelera el cliente "${c.name}"? Podrás restaurarlo.`} size="md">
              Eliminar
            </ConfirmAction>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 text-sm">
          <h3 className="mb-3 text-sm font-semibold">Datos de contacto</h3>
          <p className="flex items-center gap-2"><User size={14} className="text-muted" /> {c.contactName ?? "—"}</p>
          <p className="mt-2 flex items-center gap-2"><Phone size={14} className="text-muted" /> {c.phone ?? "—"}</p>
          <p className="mt-2 flex items-center gap-2"><Mail size={14} className="text-muted" /> {c.email ?? "—"}</p>
          {c.notes && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-surface-2 p-2 text-muted">{c.notes}</p>}
          <div className="mt-3 border-t border-border pt-3">
            <p className="text-xs font-medium text-muted">Acceso al portal</p>
            {portalUsers.length ? (
              portalUsers.map((u) => (
                <p key={u.id} className="mt-1">
                  {u.email} {!u.active && <Badge tone="gray">inactivo</Badge>}
                </p>
              ))
            ) : (
              <p className="mt-1 text-muted">Sin usuarios.</p>
            )}
            <Link href={`/usuarios?cliente=${c.id}`} className="mt-1 inline-block text-xs text-accent hover:underline">
              Gestionar accesos →
            </Link>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3 lg:col-span-2">
          <Stat label="Trabajos" value={fd.jobs.length} />
          <Stat label="Facturado" value={<MoneyTotals t={tot.facturado} />} />
          <Stat label="Cobrado (facturas)" value={<MoneyTotals t={tot.cobrado} />} tone="green" />
          <Stat label="Saldo de facturas" value={<MoneyTotals t={tot.pendiente} />} tone="amber" />
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader title="Proyectos y canales" action={<ProjectModal clientId={c.id} />} />
        {ps.length === 0 ? (
          <Empty title="Sin proyectos">Agregá el primer proyecto o canal de este cliente.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Proyecto</Th>
                <Th>Plataforma</Th>
                <Th>Estado</Th>
                <Th className="text-right">Trabajos</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {ps.map((p) => (
                <tr key={p.id}>
                  <Td>
                    <span className="font-medium">{p.name}</span>
                    {p.url && (
                      <a href={p.url} target="_blank" rel="noreferrer" className="ml-2 inline-flex text-accent">
                        <ExternalLink size={13} />
                      </a>
                    )}
                    {p.description && <p className="text-xs text-muted">{p.description}</p>}
                  </Td>
                  <Td>{p.platform ?? "—"}</Td>
                  <Td>{p.active ? <Badge tone="green">Activo</Badge> : <Badge>Inactivo</Badge>}</Td>
                  <Td className="text-right tabular-nums">
                    <Link className="hover:text-accent" href={`/produccion?cliente=${c.id}&proyecto=${p.id}`}>
                      {fd.jobs.filter((j) => j.projectId === p.id).length}
                    </Link>
                  </Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <ProjectModal clientId={c.id} project={p} />
                      <ConfirmAction action={deleteProject} fields={{ id: p.id }} confirm={`¿Enviar a la papelera el proyecto "${p.name}"?`} variant="ghost">
                        Eliminar
                      </ConfirmAction>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="mt-4">
        <CardHeader title="Trabajos del cliente" action={<LinkButton href={`/produccion?cliente=${c.id}`} variant="ghost" size="sm">Ver en producción</LinkButton>} />
        <JobsTable jobs={fd.jobs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())} calc={fd.jobCalc} clientNames={new Map([[c.id, c.name]])} projectNames={pnames} hideClient />
      </Card>
    </>
  );
}
