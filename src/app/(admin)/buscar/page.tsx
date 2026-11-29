import Link from "next/link";
import { and, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { clients, files, invoices, jobs, projects } from "@/db/schema";
import { Card, CardHeader, PageHeader, Empty } from "@/components/ui";
import { ProductionBadge } from "@/components/status";
import { FILE_CATEGORIES, PRODUCTION_STATUSES, APPROVAL_STATUSES, labelOf } from "@/lib/constants";
import { fmtDate, money } from "@/lib/utils";

export const metadata = { title: "Búsqueda" };

/** Convierte "15/11/2026" o "2026-11-15" a YYYY-MM-DD */
function asDate(q: string) {
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(q);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(q);
  return m ? q : null;
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  if (!q) return (<><PageHeader title="Búsqueda" /><Card><Empty title="Escribí algo en el buscador superior" /></Card></>);
  const like = `%${q}%`;
  const date = asDate(q);
  const statusKeys = [...PRODUCTION_STATUSES, ...APPROVAL_STATUSES].filter((s) => s.label.toLowerCase().includes(q.toLowerCase())).map((s) => s.key);

  const jobConds = [ilike(jobs.title, like), ilike(jobs.code, like), ilike(jobs.description, like), ilike(clients.name, like), ilike(projects.name, like)];
  if (date) jobConds.push(eq(jobs.requestedAt, date), eq(jobs.dueDate, date), eq(jobs.finalDeliveryAt, date), eq(jobs.firstDeliveryAt, date), eq(jobs.finalApprovalAt, date));
  for (const k of statusKeys) jobConds.push(eq(jobs.productionStatus, k), eq(jobs.approvalStatus, k));
  const js = await db
    .select({ j: jobs, client: clients.name, project: projects.name })
    .from(jobs)
    .innerJoin(clients, eq(clients.id, jobs.clientId))
    .innerJoin(projects, eq(projects.id, jobs.projectId))
    .where(and(isNull(jobs.deletedAt), or(...jobConds)))
    .orderBy(desc(jobs.createdAt))
    .limit(50);
  const cs = await db.select().from(clients).where(and(isNull(clients.deletedAt), or(ilike(clients.name, like), ilike(clients.tradeName, like), ilike(clients.contactName, like), ilike(clients.email, like)))).limit(20);
  const ps = await db.select({ p: projects, client: clients.name }).from(projects).innerJoin(clients, eq(clients.id, projects.clientId)).where(and(isNull(projects.deletedAt), ilike(projects.name, like))).limit(20);
  const invConds = [ilike(invoices.number, like), ilike(clients.name, like)];
  if (date) invConds.push(eq(invoices.issueDate, date), eq(invoices.dueDate, date));
  const invs = await db.select({ i: invoices, client: clients.name }).from(invoices).innerJoin(clients, eq(clients.id, invoices.clientId)).where(and(isNull(invoices.deletedAt), or(...invConds))).limit(30);
  const fileConds = [ilike(files.originalName, like), ilike(files.description, like)];
  if (date) fileConds.push(eq(files.documentDate, date));
  const fs = await db.select().from(files).where(and(isNull(files.deletedAt), eq(files.status, "ready"), or(...fileConds))).orderBy(desc(files.createdAt)).limit(30);
  const total = js.length + cs.length + ps.length + invs.length + fs.length;

  return (
    <>
      <PageHeader title={`Resultados para “${q}”`} subtitle={`${total} resultados`} />
      {total === 0 && <Card><Empty title="Sin resultados">Probá con otra palabra, un código (AV-2026-0001), un número de factura o una fecha (dd/mm/aaaa).</Empty></Card>}
      <div className="space-y-4">
        {js.length > 0 && (
          <Card>
            <CardHeader title={`Trabajos (${js.length})`} />
            <ul className="divide-y divide-border">
              {js.map(({ j, client, project }) => (
                <li key={j.id}><Link href={`/produccion/${j.id}`} className="flex flex-wrap items-center gap-2 px-4 py-2 hover:bg-surface-2"><span className="font-mono text-xs text-muted">{j.code}</span><span className="font-medium">{j.title}</span><span className="text-sm text-muted">{client} · {project}</span><span className="ml-auto"><ProductionBadge s={j.productionStatus} /></span></Link></li>
              ))}
            </ul>
          </Card>
        )}
        {cs.length > 0 && (
          <Card>
            <CardHeader title={`Clientes (${cs.length})`} />
            <ul className="divide-y divide-border">{cs.map((c) => <li key={c.id}><Link href={`/clientes/${c.id}`} className="block px-4 py-2 hover:bg-surface-2">{c.name} <span className="text-sm text-muted">{c.tradeName}</span></Link></li>)}</ul>
          </Card>
        )}
        {ps.length > 0 && (
          <Card>
            <CardHeader title={`Proyectos (${ps.length})`} />
            <ul className="divide-y divide-border">{ps.map(({ p, client }) => <li key={p.id}><Link href={`/produccion?cliente=${p.clientId}&proyecto=${p.id}`} className="block px-4 py-2 hover:bg-surface-2">{p.name} <span className="text-sm text-muted">· {client}</span></Link></li>)}</ul>
          </Card>
        )}
        {invs.length > 0 && (
          <Card>
            <CardHeader title={`Facturas (${invs.length})`} />
            <ul className="divide-y divide-border">{invs.map(({ i, client }) => <li key={i.id}><Link href={`/finanzas/facturas/${i.id}`} className="flex flex-wrap gap-2 px-4 py-2 hover:bg-surface-2"><span className="font-medium">{i.number}</span><span className="text-sm text-muted">{client} · {fmtDate(i.issueDate)}</span><span className="ml-auto tabular-nums">{money(i.amount, i.currency)}</span></Link></li>)}</ul>
          </Card>
        )}
        {fs.length > 0 && (
          <Card>
            <CardHeader title={`Archivos (${fs.length})`} />
            <ul className="divide-y divide-border">{fs.map((f) => <li key={f.id} className="flex flex-wrap items-center gap-2 px-4 py-2 hover:bg-surface-2"><a href={`/api/files/${f.id}`} target="_blank" className="font-medium hover:text-accent">{f.originalName}</a><span className="text-sm text-muted">{labelOf(FILE_CATEGORIES, f.category)} · {fmtDate(f.documentDate)}</span>{f.jobId && <Link href={`/produccion/${f.jobId}`} className="ml-auto text-xs text-accent">Ver expediente</Link>}</li>)}</ul>
          </Card>
        )}
      </div>
    </>
  );
}
