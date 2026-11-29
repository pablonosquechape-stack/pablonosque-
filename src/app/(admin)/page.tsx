import Link from "next/link";
import { and, count, eq, isNull } from "drizzle-orm";
import { Users, FolderKanban, Inbox, Clapperboard, Hourglass, Truck, BadgeCheck, CircleDollarSign, Receipt, Wallet, AlertTriangle, SplitSquareHorizontal, CalendarClock } from "lucide-react";
import { db } from "@/db";
import { clients, projects } from "@/db/schema";
import { getAlerts, getFinanceData } from "@/lib/data";
import { computeDashboard } from "@/lib/dashboard";
import { Card, CardHeader, PageHeader, Stat, LinkButton, Empty, Badge } from "@/components/ui";
import { MoneyTotals } from "@/components/money";
import { BarsChart, LinesChart } from "@/components/client/charts";
import { ProductionBadge } from "@/components/status";
import { fmtDate, fmtMonth, daysBetween, money } from "@/lib/utils";

export const metadata = { title: "Panel general" };

export default async function Dashboard() {
  const fd = await getFinanceData();
  const d = computeDashboard(fd);
  const [{ value: nClients }] = await db.select({ value: count() }).from(clients).where(isNull(clients.deletedAt));
  const [{ value: nProjects }] = await db.select({ value: count() }).from(projects).where(and(isNull(projects.deletedAt), eq(projects.active, true)));
  const cs = await db.select({ id: clients.id, name: clients.name }).from(clients).where(isNull(clients.deletedAt));
  const cname = new Map(cs.map((c) => [c.id, c.name]));
  const alerts = await getAlerts();

  const upcoming = fd.jobs
    .filter((j) => j.dueDate && j.dueDate >= fd.today && !["entregado", "cerrado"].includes(j.productionStatus))
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(0, 8);

  const perClient = cs
    .map((c) => {
      const js = fd.jobs.filter((j) => j.clientId === c.id);
      const pendARS = js.filter((j) => j.currency === "ARS").reduce((s, j) => s + (fd.jobCalc.get(j.id)?.balance ?? 0), 0);
      const pendUSD = js.filter((j) => j.currency === "USD").reduce((s, j) => s + (fd.jobCalc.get(j.id)?.balance ?? 0), 0);
      return { cliente: c.name, videos: js.length, ARS: Math.round(pendARS), USD: Math.round(pendUSD) };
    })
    .filter((r) => r.videos > 0);
  const ingresosUSD = d.ingresos.some((r) => (r.USD as number) > 0);

  return (
    <>
      <PageHeader
        title="Panel general"
        subtitle="Indicadores calculados en tiempo real a partir de los registros"
        actions={
          <>
            <LinkButton href="/produccion/nuevo">Nuevo trabajo</LinkButton>
            <LinkButton href="/archivo/subir" variant="outline">Subir evidencias</LinkButton>
          </>
        }
      />

      {alerts.filter((a) => a.severity === "alta").length > 0 && (
        <Link href="/alertas" className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
          <AlertTriangle size={18} />
          <span>
            Hay <strong>{alerts.filter((a) => a.severity === "alta").length}</strong> alertas importantes (entregas atrasadas, facturas vencidas o correcciones demoradas). Ver alertas →
          </span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Clientes" value={nClients} icon={<Users size={18} />} href="/clientes" />
        <Stat label="Proyectos activos" value={nProjects} icon={<FolderKanban size={18} />} href="/clientes" />
        <Stat label="Videos solicitados" value={d.counts.total} hint={`${d.counts.requestedThisMonth} este mes · ${d.counts.solicitados} sin iniciar`} icon={<Inbox size={18} />} tone="slate" href="/produccion" />
        <Stat label="En producción" value={d.counts.enProduccion} icon={<Clapperboard size={18} />} tone="sky" href="/produccion?vista=kanban" />
        <Stat label="Pendientes de aprobación" value={d.counts.pendAprobacion} icon={<Hourglass size={18} />} tone="amber" href="/produccion?aprobacion=pendiente" />
        <Stat label="Entregados" value={d.counts.entregados} icon={<Truck size={18} />} tone="green" href="/produccion?grupo=entregados" />
        <Stat label="Aprobados" value={d.counts.aprobados} icon={<BadgeCheck size={18} />} tone="green" href="/produccion?aprobacion=aprobado" />
        <Stat label="Pendientes de pago" value={d.counts.pendPago} icon={<CircleDollarSign size={18} />} tone="red" href="/produccion?pago=pendientes" />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label={`Facturado en ${fmtMonth(d.month)}`} value={<MoneyTotals t={d.facturadoMes} />} icon={<Receipt size={18} />} href="/finanzas" />
        <Stat label="Cobrado este mes" value={<MoneyTotals t={d.cobradoMes} />} hint={<>Total histórico: <MoneyTotals t={d.cobradoTotal} className="inline" /></>} icon={<Wallet size={18} />} tone="green" href="/finanzas?tab=pagos" />
        <Stat label="Pendiente de cobro" value={<MoneyTotals t={d.pendiente} />} hint="Facturas impagas + trabajos sin facturar" icon={<CircleDollarSign size={18} />} tone="amber" href="/finanzas" />
        <Stat label="Vencido" value={<MoneyTotals t={d.tot.vencido} />} icon={<AlertTriangle size={18} />} tone="red" href="/finanzas?estado=vencido" />
        <Stat label="Pagos parciales" value={d.tot.parcialCount} hint={<>Saldo: <MoneyTotals t={d.tot.parcial} className="inline" /></>} icon={<SplitSquareHorizontal size={18} />} tone="sky" href="/finanzas?estado=parcial" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Producción mensual" subtitle="Trabajos solicitados vs. entregados (últimos 12 meses)" />
          <div className="p-3">
            <BarsChart data={d.prod.map((r) => ({ ...r, mes: fmtMonth(r.mes) }))} xKey="mes" series={[{ key: "solicitados", label: "Solicitados" }, { key: "entregados", label: "Entregados" }]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Ingresos mensuales (cobrado)" subtitle={ingresosUSD ? "ARS y USD por separado, sin conversión" : "Pagos confirmados en ARS"} />
          <div className="p-3">
            <LinesChart money data={d.ingresos.map((r) => ({ ...r, mes: fmtMonth(r.mes as string) }))} xKey="mes" series={ingresosUSD ? [{ key: "ARS", label: "ARS" }, { key: "USD", label: "USD" }] : [{ key: "ARS", label: "ARS" }]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Saldo pendiente por cliente" subtitle="Precio acordado menos pagos confirmados" />
          <div className="p-3">
            <BarsChart money horizontal data={perClient.filter((r) => r.ARS > 0 || r.USD > 0)} xKey="cliente" series={perClient.some((r) => r.USD > 0) ? [{ key: "ARS", label: "ARS" }, { key: "USD", label: "USD" }] : [{ key: "ARS", label: "ARS" }]} height={Math.max(160, perClient.length * 48)} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Videos por cliente" />
          <div className="p-3">
            <BarsChart horizontal data={perClient} xKey="cliente" series={[{ key: "videos", label: "Videos" }]} height={Math.max(160, perClient.length * 48)} />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Distribución por estado de producción" />
          <div className="p-3">
            <BarsChart horizontal data={d.statusDist} xKey="estado" series={[{ key: "cantidad", label: "Trabajos" }]} height={Math.max(160, d.statusDist.length * 34)} />
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title={<span className="flex items-center gap-2"><CalendarClock size={16} /> Próximas entregas</span>} action={<LinkButton href="/calendario" variant="ghost" size="sm">Ver calendario</LinkButton>} />
        {upcoming.length === 0 ? (
          <Empty title="No hay entregas programadas">Cargá una “fecha comprometida de entrega” en los trabajos para verlas aquí.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {upcoming.map((j) => {
              const days = daysBetween(fd.today, j.dueDate!);
              return (
                <li key={j.id}>
                  <Link href={`/produccion/${j.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
                    <span className="w-24 text-sm font-medium tabular-nums">{fmtDate(j.dueDate)}</span>
                    <Badge tone={days <= 1 ? "red" : days <= 3 ? "amber" : "gray"}>{days === 0 ? "Hoy" : days === 1 ? "Mañana" : `En ${days} días`}</Badge>
                    <span className="min-w-0 flex-1 truncate text-sm">
                      <span className="font-mono text-xs text-muted">{j.code}</span> {j.title} <span className="text-muted">· {cname.get(j.clientId)}</span>
                    </span>
                    <ProductionBadge s={j.productionStatus} />
                    <span className="text-sm tabular-nums text-muted">{money(j.price, j.currency)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
