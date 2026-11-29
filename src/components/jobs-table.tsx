import Link from "next/link";
import type { Job } from "@/db/schema";
import type { JobCalc } from "@/lib/finance";
import { Table, Th, Td, Empty } from "@/components/ui";
import { ApprovalBadge, BillingBadge, ProductionBadge } from "@/components/status";
import { CONTENT_TYPES, labelOf } from "@/lib/constants";
import { fmtDate, money } from "@/lib/utils";

export function JobsTable({
  jobs,
  calc,
  clientNames,
  projectNames,
  hideClient,
}: {
  jobs: Job[];
  calc: Map<string, JobCalc>;
  clientNames: Map<string, string>;
  projectNames: Map<string, string>;
  hideClient?: boolean;
}) {
  if (!jobs.length) return <Empty title="No hay trabajos que coincidan" />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Código</Th>
          <Th>Video</Th>
          {!hideClient && <Th>Cliente</Th>}
          <Th>Producción</Th>
          <Th>Aprobación</Th>
          <Th>Pago</Th>
          <Th>Entrega</Th>
          <Th className="text-right">Precio</Th>
          <Th className="text-right">Saldo</Th>
        </tr>
      </thead>
      <tbody>
        {jobs.map((j) => {
          const c = calc.get(j.id);
          return (
            <tr key={j.id} className="hover:bg-surface-2">
              <Td className="font-mono text-xs">
                <Link href={`/produccion/${j.id}`} className="hover:text-accent">
                  {j.code}
                </Link>
              </Td>
              <Td>
                <Link href={`/produccion/${j.id}`} className="font-medium hover:text-accent">
                  {j.title}
                </Link>
                <p className="text-xs text-muted">
                  {labelOf(CONTENT_TYPES, j.contentType)} · {projectNames.get(j.projectId)}
                </p>
              </Td>
              {!hideClient && <Td className="text-sm">{clientNames.get(j.clientId)}</Td>}
              <Td>
                <ProductionBadge s={j.productionStatus} />
              </Td>
              <Td>
                <ApprovalBadge s={j.approvalStatus} />
              </Td>
              <Td>{c && <BillingBadge s={c.status} />}</Td>
              <Td className="text-sm tabular-nums">
                {j.finalDeliveryAt ? fmtDate(j.finalDeliveryAt) : j.dueDate ? <span className="text-muted">Comp. {fmtDate(j.dueDate)}</span> : "—"}
              </Td>
              <Td className="text-right tabular-nums">{money(j.price, j.currency)}</Td>
              <Td className="text-right tabular-nums">{c && c.balance > 0 ? money(c.balance, j.currency) : "—"}</Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
