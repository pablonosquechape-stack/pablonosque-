import Link from "next/link";
import { getClientsWithProjects, getFinanceData } from "@/lib/data";
import { Card, PageHeader, LinkButton, Select, Input, Button, buttonClass } from "@/components/ui";
import { JobsTable } from "@/components/jobs-table";
import { Kanban } from "@/components/client/kanban";
import { APPROVAL_STATUSES, CONTENT_TYPES, JOB_BILLING_STATUSES, PRODUCTION_STATUSES, labelOf } from "@/lib/constants";
import { DELIVERED, IN_PRODUCTION } from "@/lib/dashboard";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Producción" };

type SP = Record<string, string | undefined>;

export default async function ProductionPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const cs = await getClientsWithProjects();
  const fd = await getFinanceData();
  const cname = new Map(cs.map((c) => [c.id, c.name]));
  const pname = new Map(cs.flatMap((c) => c.projects.map((p) => [p.id, p.name] as const)));
  const q = (sp.q ?? "").trim().toLowerCase();

  let list = fd.jobs.filter((j) => {
    const c = fd.jobCalc.get(j.id)!;
    const ref = j.requestedAt ?? j.createdAt.toISOString().slice(0, 10);
    if (sp.cliente && j.clientId !== sp.cliente) return false;
    if (sp.proyecto && j.projectId !== sp.proyecto) return false;
    if (sp.estado && j.productionStatus !== sp.estado) return false;
    if (sp.aprobacion && j.approvalStatus !== sp.aprobacion) return false;
    if (sp.tipo && j.contentType !== sp.tipo) return false;
    if (sp.pago === "pendientes" && !(c.balance > 0)) return false;
    if (sp.pago && sp.pago !== "pendientes" && c.status !== sp.pago) return false;
    if (sp.grupo === "produccion" && !IN_PRODUCTION.includes(j.productionStatus)) return false;
    if (sp.grupo === "entregados" && !(DELIVERED.includes(j.productionStatus) || j.finalDeliveryAt)) return false;
    if (sp.grupo === "abiertos" && j.productionStatus === "cerrado") return false;
    if (sp.desde && ref < sp.desde) return false;
    if (sp.hasta && ref > sp.hasta) return false;
    if (q && ![j.code, j.title, j.description ?? "", cname.get(j.clientId) ?? "", pname.get(j.projectId) ?? ""].some((s) => s.toLowerCase().includes(q))) return false;
    return true;
  });
  list = list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const kanban = sp.vista === "kanban";
  const qs = (patch: SP) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/produccion?${u}`;
  };
  const filtered = Object.keys(sp).some((k) => k !== "vista" && sp[k]);

  return (
    <>
      <PageHeader
        title="Producción audiovisual"
        subtitle={`${list.length} de ${fd.jobs.length} trabajos`}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-border p-0.5">
              <Link href={qs({ vista: undefined })} className={buttonClass(kanban ? "ghost" : "secondary", "sm")}>Tabla</Link>
              <Link href={qs({ vista: "kanban" })} className={buttonClass(kanban ? "secondary" : "ghost", "sm")}>Kanban</Link>
            </div>
            <LinkButton href="/produccion/nuevo">Nuevo trabajo</LinkButton>
          </>
        }
      />
      <Card className="mb-4 p-3">
        <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5" method="get">
          {kanban && <input type="hidden" name="vista" value="kanban" />}
          <Input name="q" defaultValue={sp.q} placeholder="Buscar por nombre, código…" className="lg:col-span-2" />
          <Select name="cliente" defaultValue={sp.cliente ?? ""}>
            <option value="">Todos los clientes</option>
            {cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select name="proyecto" defaultValue={sp.proyecto ?? ""}>
            <option value="">Todos los proyectos</option>
            {cs.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {c.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            ))}
          </Select>
          <Select name="tipo" defaultValue={sp.tipo ?? ""}>
            <option value="">Todo tipo de contenido</option>
            {CONTENT_TYPES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </Select>
          <Select name="estado" defaultValue={sp.estado ?? ""}>
            <option value="">Todo estado de producción</option>
            {PRODUCTION_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
          <Select name="aprobacion" defaultValue={sp.aprobacion ?? ""}>
            <option value="">Todo estado de aprobación</option>
            {APPROVAL_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
          <Select name="pago" defaultValue={sp.pago ?? ""}>
            <option value="">Todo estado de pago</option>
            <option value="pendientes">Con saldo pendiente</option>
            {JOB_BILLING_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
          <div className="flex gap-2">
            <Input type="date" name="desde" defaultValue={sp.desde} title="Solicitado desde" aria-label="Solicitado desde" />
            <Input type="date" name="hasta" defaultValue={sp.hasta} title="Solicitado hasta" aria-label="Solicitado hasta" />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">Filtrar</Button>
            {filtered && <LinkButton href={kanban ? "/produccion?vista=kanban" : "/produccion"} variant="ghost">Limpiar</LinkButton>}
          </div>
        </form>
      </Card>

      {kanban ? (
        <Kanban
          cards={list.map((j) => ({
            id: j.id,
            code: j.code,
            title: j.title,
            client: cname.get(j.clientId) ?? "",
            project: pname.get(j.projectId) ?? "",
            status: j.productionStatus,
            approval: j.approvalStatus,
            approvalLabel: labelOf(APPROVAL_STATUSES, j.approvalStatus),
            billingLabel: labelOf(JOB_BILLING_STATUSES, fd.jobCalc.get(j.id)!.status),
            due: j.dueDate ? fmtDate(j.dueDate) : null,
            late: !!j.dueDate && j.dueDate < fd.today && !DELIVERED.includes(j.productionStatus),
          }))}
        />
      ) : (
        <Card>
          <JobsTable jobs={list} calc={fd.jobCalc} clientNames={cname} projectNames={pname} />
        </Card>
      )}
    </>
  );
}
