import { getClientsWithProjects } from "@/lib/data";
import { buildClientReport, monthRange } from "@/lib/report";
import { Card, PageHeader, Select, Input, Button, Empty, buttonClass } from "@/components/ui";
import { ReportView } from "@/components/report-view";
import { todayAR } from "@/lib/utils";

export const metadata = { title: "Informes" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ cliente?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const cs = await getClientsWithProjects();
  const today = todayAR();
  const prevMonth = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const cur = monthRange(today.slice(0, 7));
  const prev = monthRange(prevMonth);
  const from = sp.desde || cur.from;
  const to = sp.hasta || cur.to;
  const clientId = sp.cliente ?? "";
  const report = clientId && clientId !== "todos" ? await buildClientReport(clientId, from, to).catch(() => null) : null;
  const q = (fmt: string, extra = "") => `/api/reports?cliente=${clientId}&desde=${from}&hasta=${to}&formato=${fmt}${extra}`;
  const preset = (r: { from: string; to: string }) => `/informes?cliente=${clientId}&desde=${r.from}&hasta=${r.to}`;

  return (
    <>
      <PageHeader title="Informes para clientes" subtitle="Mensuales o por período personalizado. Exportables a PDF, Excel y CSV." />
      <Card className="no-print mb-4 p-3">
        <form method="get" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Select name="cliente" defaultValue={clientId} required>
            <option value="">— Elegir cliente —</option>
            <option value="todos">Todos los clientes (informe mensual consolidado)</option>
            {cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Input type="date" name="desde" defaultValue={from} aria-label="Desde" />
          <Input type="date" name="hasta" defaultValue={to} aria-label="Hasta" />
          <Button type="submit" className="lg:col-span-2">Generar informe</Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          <a className="text-accent hover:underline" href={preset(cur)}>Mes actual</a>
          <a className="text-accent hover:underline" href={preset(prev)}>Mes anterior</a>
          <a className="text-accent hover:underline" href={preset({ from: `${today.slice(0, 4)}-01-01`, to: today })}>Año en curso</a>
        </div>
      </Card>
      {clientId && (
        <div className="no-print mb-4 flex flex-wrap gap-2">
          <a href={q("pdf", "&ver=1")} target="_blank" className={buttonClass("primary")}>Ver PDF</a>
          <a href={q("pdf")} className={buttonClass("outline")}>Descargar PDF</a>
          <a href={q("xlsx")} className={buttonClass("outline")}>Descargar Excel</a>
          {clientId !== "todos" && <a href={q("csv")} className={buttonClass("outline")}>Descargar CSV</a>}
        </div>
      )}
      {!clientId && <Card><Empty title="Elegí un cliente y un período para generar el informe" /></Card>}
      {clientId === "todos" && <Card><Empty title="Informe consolidado listo">Descargalo en PDF (una sección por cliente) o Excel (una hoja por cliente).</Empty></Card>}
      {report && <ReportView r={report} />}
    </>
  );
}
