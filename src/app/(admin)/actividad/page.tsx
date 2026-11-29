import { and, desc, eq, gte, ilike, lte, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { activityLog } from "@/db/schema";
import { Card, PageHeader, Table, Th, Td, Input, Select, Button, Badge, LinkButton } from "@/components/ui";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Registro de actividad" };
const PAGE = 100;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.p ?? 0) || 0);
  const conds: SQL[] = [];
  if (sp.entidad) conds.push(eq(activityLog.entity, sp.entidad));
  if (sp.q) conds.push(ilike(activityLog.summary, `%${sp.q}%`));
  if (sp.desde) conds.push(gte(activityLog.createdAt, new Date(`${sp.desde}T00:00:00-03:00`)));
  if (sp.hasta) conds.push(lte(activityLog.createdAt, new Date(`${sp.hasta}T23:59:59-03:00`)));
  const rows = await db.select().from(activityLog).where(conds.length ? and(...conds) : undefined).orderBy(desc(activityLog.createdAt)).limit(PAGE + 1).offset(page * PAGE);
  const more = rows.length > PAGE;
  const qs = (p: number) => `/actividad?${new URLSearchParams(Object.entries({ ...sp, p: String(p) }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <>
      <PageHeader title="Registro de actividad" subtitle="Quién hizo qué y cuándo. Este registro no puede modificarse ni borrarse." />
      <Card className="mb-4 p-3">
        <form className="grid gap-2 sm:grid-cols-5">
          <Input name="q" defaultValue={sp.q} placeholder="Buscar en la descripción" className="sm:col-span-2" />
          <Select name="entidad" defaultValue={sp.entidad ?? ""}>
            <option value="">Todo</option>
            {["trabajo", "historial", "cliente", "proyecto", "archivo", "factura", "pago", "usuario", "sesion", "informe", "papelera", "respaldo"].map((e) => <option key={e} value={e}>{e}</option>)}
          </Select>
          <div className="flex gap-2"><Input type="date" name="desde" defaultValue={sp.desde} aria-label="Desde" /><Input type="date" name="hasta" defaultValue={sp.hasta} aria-label="Hasta" /></div>
          <Button type="submit">Filtrar</Button>
        </form>
      </Card>
      <Card>
        <Table>
          <thead><tr><Th>Fecha y hora</Th><Th>Usuario</Th><Th>Acción</Th><Th>Descripción</Th><Th>IP</Th></tr></thead>
          <tbody>
            {rows.slice(0, PAGE).map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap text-xs tabular-nums">{fmtDateTime(r.createdAt)}</Td>
                <Td className="text-sm">{r.userName ?? "Sistema"}</Td>
                <Td><Badge tone={r.action === "eliminar" ? "red" : r.action === "crear" ? "green" : "gray"}>{r.action} · {r.entity}</Badge></Td>
                <Td className="text-sm">
                  {r.summary}
                  {r.details != null && (
                    <details className="mt-1 text-xs text-muted"><summary className="cursor-pointer">Detalle</summary><pre className="mt-1 max-w-xl overflow-auto whitespace-pre-wrap">{JSON.stringify(r.details, null, 1)}</pre></details>
                  )}
                </Td>
                <Td className="text-xs text-muted">{r.ip ?? "—"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <div className="flex justify-between p-3">
          {page > 0 ? <LinkButton href={qs(page - 1)} variant="outline" size="sm">← Más recientes</LinkButton> : <span />}
          {more && <LinkButton href={qs(page + 1)} variant="outline" size="sm">Anteriores →</LinkButton>}
        </div>
      </Card>
    </>
  );
}
