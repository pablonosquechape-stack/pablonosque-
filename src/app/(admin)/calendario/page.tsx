import Link from "next/link";
import { getClientsWithProjects, getFinanceData } from "@/lib/data";
import { calendarItems, CAL_KINDS } from "@/lib/calendar";
import { Card, PageHeader, LinkButton, Empty } from "@/components/ui";
import { cn, fmtDate } from "@/lib/utils";

export const metadata = { title: "Calendario" };
const DOW = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ mes?: string; cliente?: string; tipo?: string }> }) {
  const sp = await searchParams;
  const fd = await getFinanceData(sp.cliente || undefined);
  const cs = await getClientsWithProjects();
  const month = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : fd.today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  let items = calendarItems(fd, new Map(cs.map((c) => [c.id, c.name])));
  if (sp.tipo) items = items.filter((i) => i.kind === sp.tipo);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const monthItems = items.filter((i) => i.date.startsWith(month));
  const qs = (p: Record<string, string | undefined>) => `/calendario?${new URLSearchParams(Object.entries({ ...sp, ...p }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <>
      <PageHeader
        title="Calendario"
        subtitle="Entregas, aprobaciones pendientes, vencimientos y pagos"
        actions={
          <>
            <LinkButton href={qs({ mes: prev })} variant="outline">←</LinkButton>
            <LinkButton href={qs({ mes: undefined })} variant="outline">Hoy</LinkButton>
            <LinkButton href={qs({ mes: next })} variant="outline">→</LinkButton>
          </>
        }
      />
      <form method="get" className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <input type="hidden" name="mes" value={month} />
        <select name="cliente" defaultValue={sp.cliente ?? ""} className="h-9 rounded-lg border border-border bg-surface px-2">
          <option value="">Todos los clientes</option>
          {cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="tipo" defaultValue={sp.tipo ?? ""} className="h-9 rounded-lg border border-border bg-surface px-2">
          <option value="">Todos los tipos</option>
          {Object.entries(CAL_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <button className="h-9 rounded-lg bg-primary px-3 text-primary-fg">Filtrar</button>
      </form>
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        {Object.entries(CAL_KINDS).map(([k, v]) => <span key={k} className={cn("rounded px-2 py-0.5", v.cls)}>{v.label}</span>)}
        <span className="rounded border border-red-500 px-2 py-0.5">Borde rojo = atrasado</span>
      </div>
      <h2 className="mb-2 text-lg font-semibold">{MONTHS[m - 1]} {y}</h2>
      <Card className="hidden overflow-hidden md:block">
        <div className="grid grid-cols-7 border-b border-border bg-surface-2 text-center text-xs font-semibold text-muted">
          {DOW.map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const its = d ? items.filter((x) => x.date === d) : [];
            return (
              <div key={i} className={cn("min-h-28 border-b border-r border-border p-1", !d && "bg-surface-2/50", d === fd.today && "bg-sky-50 dark:bg-sky-950/30")}>
                {d && <p className={cn("mb-1 text-right text-xs", d === fd.today ? "font-bold text-accent" : "text-muted")}>{Number(d.slice(8))}</p>}
                <div className="space-y-0.5">
                  {its.slice(0, 4).map((it, k) => (
                    <Link key={k} href={it.href} title={`${CAL_KINDS[it.kind].label}: ${it.title}`} className={cn("block truncate rounded px-1 py-0.5 text-[11px] leading-tight", CAL_KINDS[it.kind].cls, it.late && "ring-1 ring-red-500")}>
                      {it.title}
                    </Link>
                  ))}
                  {its.length > 4 && <p className="px-1 text-[11px] text-muted">+{its.length - 4} más</p>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      {/* Vista agenda (celulares) */}
      <Card className="md:hidden">
        {monthItems.length === 0 ? <Empty title="Sin eventos este mes" /> : (
          <ul className="divide-y divide-border">
            {monthItems.map((it, k) => (
              <li key={k}>
                <Link href={it.href} className="flex items-start gap-3 px-3 py-2">
                  <span className="w-20 shrink-0 text-sm font-medium tabular-nums">{fmtDate(it.date).slice(0, 5)}</span>
                  <span className="min-w-0">
                    <span className={cn("rounded px-1.5 py-0.5 text-[11px]", CAL_KINDS[it.kind].cls, it.late && "ring-1 ring-red-500")}>{CAL_KINDS[it.kind].label}</span>
                    <span className="mt-0.5 block truncate text-sm">{it.title}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
