import { requireUser } from "@/lib/auth";
import { buildClientReport, monthRange } from "@/lib/report";
import { Card, PageHeader, Input, Button, buttonClass } from "@/components/ui";
import { ReportView } from "@/components/report-view";
import { todayAR } from "@/lib/utils";

export const metadata = { title: "Informe" };

export default async function PortalReport({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const cur = monthRange(todayAR().slice(0, 7));
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.desde ?? "") ? sp.desde! : cur.from;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.hasta ?? "") ? sp.hasta! : cur.to;
  const r = await buildClientReport(u.clientId!, from, to);
  const q = (f: string) => `/api/reports?desde=${from}&hasta=${to}&formato=${f}`;
  return (
    <>
      <PageHeader title="Informe de trabajos" />
      <Card className="no-print mb-4 p-3">
        <form className="flex flex-wrap gap-2">
          <Input type="date" name="desde" defaultValue={from} className="w-auto" aria-label="Desde" />
          <Input type="date" name="hasta" defaultValue={to} className="w-auto" aria-label="Hasta" />
          <Button type="submit">Ver</Button>
          <a className={buttonClass("outline")} href={q("pdf")}>PDF</a>
          <a className={buttonClass("outline")} href={q("xlsx")}>Excel</a>
          <a className={buttonClass("outline")} href={q("csv")}>CSV</a>
        </form>
      </Card>
      <ReportView r={r} />
    </>
  );
}
