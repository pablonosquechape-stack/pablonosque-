import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getFinanceData } from "@/lib/data";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Card, PageHeader, Stat, Table, Th, Td, Empty } from "@/components/ui";
import { ApprovalBadge, BillingBadge, ProductionBadge } from "@/components/status";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Mis trabajos" };

export default async function PortalHome() {
  const u = await requireUser();
  const fd = await getFinanceData(u.clientId!); // siempre filtrado por el cliente del usuario
  const ps = await db.select().from(projects).where(eq(projects.clientId, u.clientId!));
  const pname = new Map(ps.map((p) => [p.id, p.name]));
  const list = [...fd.jobs].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return (
    <>
      <PageHeader title={`Hola, ${u.name}`} subtitle="Estado actualizado de tus videos" />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Trabajos" value={list.length} />
        <Stat label="En curso" value={list.filter((j) => !["entregado", "cerrado"].includes(j.productionStatus)).length} tone="sky" />
        <Stat label="Esperan tu aprobación" value={list.filter((j) => j.approvalStatus === "pendiente").length} tone="amber" />
        <Stat label="Entregados" value={list.filter((j) => ["entregado", "cerrado"].includes(j.productionStatus)).length} tone="green" />
      </div>
      <Card>
        {list.length === 0 ? <Empty title="Todavía no hay trabajos registrados" /> : (
          <Table>
            <thead><tr><Th>Video</Th><Th>Producción</Th><Th>Aprobación</Th><Th>Pago</Th><Th>Entrega</Th></tr></thead>
            <tbody>
              {list.map((j) => (
                <tr key={j.id} className="hover:bg-surface-2">
                  <Td><Link href={`/portal/trabajos/${j.id}`} className="font-medium hover:text-accent">{j.title}</Link><p className="text-xs text-muted"><span className="font-mono">{j.code}</span> · {pname.get(j.projectId)}</p></Td>
                  <Td><ProductionBadge s={j.productionStatus} /></Td>
                  <Td><ApprovalBadge s={j.approvalStatus} /></Td>
                  <Td><BillingBadge s={fd.jobCalc.get(j.id)!.status} /></Td>
                  <Td className="tabular-nums text-sm">{j.finalDeliveryAt ? fmtDate(j.finalDeliveryAt) : j.dueDate ? `Prevista ${fmtDate(j.dueDate)}` : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
