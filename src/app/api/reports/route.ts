import { NextResponse, type NextRequest } from "next/server";
import { asc, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { buildClientReport } from "@/lib/report";
import { reportToCsv, reportsToPdf, reportsToXlsx } from "@/lib/report-export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const D = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const from = sp.get("desde") ?? "";
  const to = sp.get("hasta") ?? "";
  const format = sp.get("formato") ?? "pdf";
  let clientId = sp.get("cliente") ?? "";
  if (!D.test(from) || !D.test(to) || from > to) return NextResponse.json({ error: "Período inválido" }, { status: 400 });
  if (!["pdf", "xlsx", "csv"].includes(format)) return NextResponse.json({ error: "Formato inválido" }, { status: 400 });

  // Un cliente solo puede obtener SU propio informe
  if (user.role === "client") clientId = user.clientId!;
  let ids: string[];
  if (clientId === "todos" && user.role === "admin") {
    ids = (await db.select({ id: clients.id }).from(clients).where(isNull(clients.deletedAt)).orderBy(asc(clients.name))).map((c) => c.id);
  } else {
    if (!/^[0-9a-f-]{36}$/i.test(clientId)) return NextResponse.json({ error: "Elegí un cliente" }, { status: 400 });
    ids = [clientId];
  }
  try {
    const reports = await Promise.all(ids.map((id) => buildClientReport(id, from, to)));
    const base = `informe-${ids.length > 1 ? "todos-los-clientes" : reports[0].client.name.normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase()}-${from}_${to}`;
    await logActivity(user, "exportar", "informe", ids.length > 1 ? "todos" : ids[0], `Exportó informe ${format.toUpperCase()} (${from} a ${to})`);
    if (format === "csv") {
      if (reports.length > 1) return NextResponse.json({ error: "El CSV es por cliente. Para todos los clientes usá Excel o PDF." }, { status: 400 });
      return new NextResponse(reportToCsv(reports[0]), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.csv"` } });
    }
    if (format === "xlsx") {
      const buf = await reportsToXlsx(reports);
      return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${base}.xlsx"` } });
    }
    const pdf = await reportsToPdf(reports);
    return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${sp.get("ver") === "1" ? "inline" : "attachment"}; filename="${base}.pdf"` } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
