import { NextResponse } from "next/server";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { formatInTimeZone } from "date-fns-tz";
import { TIMEZONE } from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Exporta todos los registros (sin contraseñas ni sesiones) en JSON. Los archivos se respaldan aparte. */
export async function GET() {
  const u = await getCurrentUser();
  if (!u || u.role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const data = {
    exportedAt: new Date().toISOString(),
    app: "audiovisual-manager-pro",
    clients: await db.select().from(s.clients),
    projects: await db.select().from(s.projects),
    jobs: await db.select().from(s.jobs),
    jobEvents: await db.select().from(s.jobEvents),
    invoices: await db.select().from(s.invoices),
    invoiceJobs: await db.select().from(s.invoiceJobs),
    payments: await db.select().from(s.payments),
    files: await db.select().from(s.files),
    comments: await db.select().from(s.comments),
    users: (await db.select().from(s.users)).map(({ passwordHash: _p, ...r }) => (void _p, r)),
    activityLog: await db.select().from(s.activityLog),
  };
  await logActivity(u, "exportar", "respaldo", null, "Descargó un respaldo completo de datos (JSON)");
  const name = `respaldo-avm-${formatInTimeZone(new Date(), TIMEZONE, "yyyy-MM-dd-HHmm")}.json`;
  return new NextResponse(JSON.stringify(data, null, 1), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${name}"` } });
}
