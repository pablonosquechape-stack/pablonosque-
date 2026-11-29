import Link from "next/link";
import { AlertTriangle, Clock, FileWarning, Hourglass, Scissors, Wallet, ShieldQuestion } from "lucide-react";
import { getAlerts, type Alert } from "@/lib/data";
import { Card, PageHeader, Empty, Badge } from "@/components/ui";
import { ALERTS } from "@/lib/constants";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Alertas" };

const GROUPS: { kind: Alert["kind"]; title: string; icon: React.ElementType }[] = [
  { kind: "atraso", title: "Entregas atrasadas", icon: Clock },
  { kind: "vencida", title: "Facturas vencidas", icon: FileWarning },
  { kind: "correcciones", title: "Videos pendientes de corrección", icon: Scissors },
  { kind: "guion", title: `Guiones esperando aprobación (más de ${ALERTS.scriptApprovalDays} días)`, icon: Hourglass },
  { kind: "sin_aprobacion", title: "Trabajos entregados sin aprobación registrada", icon: ShieldQuestion },
  { kind: "por_vencer", title: `Facturas que vencen en los próximos ${ALERTS.dueSoonDays} días`, icon: AlertTriangle },
  { kind: "pago", title: "Trabajos entregados con pago pendiente", icon: Wallet },
];

export default async function AlertsPage() {
  const alerts = await getAlerts();
  return (
    <>
      <PageHeader title="Alertas" subtitle="Detectadas automáticamente a partir de fechas, estados y saldos" />
      {alerts.length === 0 && <Card><Empty title="Todo en orden: no hay alertas." /></Card>}
      <div className="space-y-4">
        {GROUPS.map((g) => {
          const list = alerts.filter((a) => a.kind === g.kind);
          if (!list.length) return null;
          const Icon = g.icon;
          return (
            <Card key={g.kind}>
              <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                <Icon size={16} className="text-accent" />
                <h2 className="text-sm font-semibold">{g.title}</h2>
                <Badge tone={list.some((a) => a.severity === "alta") ? "red" : "amber"}>{list.length}</Badge>
              </div>
              <ul className="divide-y divide-border">
                {list.map((a, i) => (
                  <li key={i}>
                    <Link href={a.href} className="flex flex-wrap items-center gap-2 px-4 py-2.5 hover:bg-surface-2">
                      <span className={`h-2 w-2 rounded-full ${a.severity === "alta" ? "bg-red-500" : "bg-amber-500"}`} />
                      <span className="text-sm font-medium">{a.title}</span>
                      <span className="text-sm text-muted">{a.detail}</span>
                      {a.date && <span className="ml-auto text-xs tabular-nums text-muted">{fmtDate(a.date)}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </>
  );
}
