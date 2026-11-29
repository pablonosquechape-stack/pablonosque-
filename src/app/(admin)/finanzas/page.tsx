import Link from "next/link";
import { getClientsWithProjects, getFinanceData } from "@/lib/data";
import { invoiceTotals, addTo, type CurrencyTotals } from "@/lib/finance";
import { lastMonths } from "@/lib/dashboard";
import { Card, CardHeader, PageHeader, LinkButton, Stat, Table, Th, Td, Empty, Input, Select, Button, buttonClass } from "@/components/ui";
import { InvoiceBadge } from "@/components/status";
import { MoneyTotals } from "@/components/money";
import { BarsChart } from "@/components/client/charts";
import { INVOICE_STATUSES, PAYMENT_METHODS, labelOf } from "@/lib/constants";
import { fmtDate, fmtMonth, money } from "@/lib/utils";

export const metadata = { title: "Finanzas" };
type SP = Record<string, string | undefined>;

export default async function FinancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "facturas";
  const cs = await getClientsWithProjects();
  const cname = new Map(cs.map((c) => [c.id, c.name]));
  const fd = await getFinanceData();
  const jobCode = new Map(fd.jobs.map((j) => [j.id, j.code]));
  const inRange = (d: string) => (!sp.desde || d >= sp.desde) && (!sp.hasta || d <= sp.hasta);

  const invs = fd.invoices.filter((i) => {
    const c = fd.invoiceCalc.get(i.id)!;
    if (sp.cliente && i.clientId !== sp.cliente) return false;
    if (sp.moneda && i.currency !== sp.moneda) return false;
    if (sp.estado && c.status !== sp.estado && !(sp.estado === "parcial" && c.paid > 0 && c.balance > 0)) return false;
    if (!inRange(i.issueDate)) return false;
    if (sp.q && !i.number.toLowerCase().includes(sp.q.toLowerCase())) return false;
    return true;
  });
  const pays = fd.payments.filter((p) => (!sp.cliente || p.clientId === sp.cliente) && (!sp.moneda || p.currency === sp.moneda) && inRange(p.paidAt));
  const tot = invoiceTotals(invs, fd.invoiceCalc);
  const cobrado: CurrencyTotals = {};
  pays.forEach((p) => addTo(cobrado, p.currency, Number(p.amount)));

  // Ingresos por cliente y por mes (pagos confirmados)
  const byClient = cs
    .map((c) => {
      const t: CurrencyTotals = {};
      const f: CurrencyTotals = {};
      pays.filter((p) => p.clientId === c.id).forEach((p) => addTo(t, p.currency, Number(p.amount)));
      invs.filter((i) => i.clientId === c.id && !i.cancelled).forEach((i) => addTo(f, i.currency, Number(i.amount)));
      const pend: CurrencyTotals = {};
      invs.filter((i) => i.clientId === c.id).forEach((i) => addTo(pend, i.currency, fd.invoiceCalc.get(i.id)!.balance));
      return { c, cobrado: t, facturado: f, pendiente: pend };
    })
    .filter((r) => Object.keys(r.cobrado).length || Object.keys(r.facturado).length);
  const months = lastMonths(12);
  const byMonth = months.map((m) => {
    const row = { mes: fmtMonth(m), key: m, ARS: 0, USD: 0, fARS: 0, fUSD: 0 };
    pays.filter((p) => p.paidAt.startsWith(m)).forEach((p) => (row[p.currency as "ARS" | "USD"] += Number(p.amount)));
    invs.filter((i) => !i.cancelled && i.issueDate.startsWith(m)).forEach((i) => (row[`f${i.currency}` as "fARS" | "fUSD"] += Number(i.amount)));
    return row;
  });
  const qs = (patch: SP) => `/finanzas?${new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <>
      <PageHeader
        title="Finanzas"
        subtitle="Montos en ARS y USD se muestran por separado (sin conversión)"
        actions={
          <>
            <LinkButton href="/finanzas/facturas/nueva">Nueva factura</LinkButton>
            <LinkButton href="/finanzas/pagos/nuevo" variant="outline">Registrar pago</LinkButton>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Total facturado" value={<MoneyTotals t={tot.facturado} />} />
        <Stat label="Total cobrado" value={<MoneyTotals t={cobrado} />} tone="green" hint="Pagos confirmados del período" />
        <Stat label="Total pendiente" value={<MoneyTotals t={tot.pendiente} />} tone="amber" hint="Saldo de facturas" />
        <Stat label="Total vencido" value={<MoneyTotals t={tot.vencido} />} tone="red" href={qs({ estado: "vencido", tab: "facturas" })} />
        <Stat label="Pagos parciales" value={tot.parcialCount} hint={<>Saldo: <MoneyTotals t={tot.parcial} className="inline" /></>} tone="sky" href={qs({ estado: "parcial", tab: "facturas" })} />
      </div>

      <Card className="my-4 p-3">
        <form method="get" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <input type="hidden" name="tab" value={tab} />
          <Input name="q" defaultValue={sp.q} placeholder="N° de factura" />
          <Select name="cliente" defaultValue={sp.cliente ?? ""}>
            <option value="">Todos los clientes</option>
            {cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select name="estado" defaultValue={sp.estado ?? ""}>
            <option value="">Todo estado de pago</option>
            {INVOICE_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
          <Select name="moneda" defaultValue={sp.moneda ?? ""}>
            <option value="">ARS y USD</option>
            <option value="ARS">Solo ARS</option>
            <option value="USD">Solo USD</option>
          </Select>
          <div className="flex gap-2 lg:col-span-2">
            <Input type="date" name="desde" defaultValue={sp.desde} aria-label="Desde" title="Desde" />
            <Input type="date" name="hasta" defaultValue={sp.hasta} aria-label="Hasta" title="Hasta" />
            <Button type="submit">Filtrar</Button>
          </div>
        </form>
      </Card>

      <div className="mb-3 inline-flex rounded-lg border border-border p-0.5">
        {[["facturas", "Facturas"], ["pagos", "Pagos"], ["resumen", "Ingresos por cliente y mes"]].map(([k, l]) => (
          <Link key={k} href={qs({ tab: k })} className={buttonClass(tab === k ? "secondary" : "ghost", "sm")}>{l}</Link>
        ))}
      </div>

      {tab === "facturas" && (
        <Card>
          {invs.length === 0 ? <Empty title="No hay facturas que coincidan" /> : (
            <Table>
              <thead><tr><Th>Factura</Th><Th>Cliente</Th><Th>Emisión</Th><Th>Vencimiento</Th><Th>Estado</Th><Th className="text-right">Importe</Th><Th className="text-right">Cobrado</Th><Th className="text-right">Saldo</Th></tr></thead>
              <tbody>
                {invs.map((i) => {
                  const c = fd.invoiceCalc.get(i.id)!;
                  return (
                    <tr key={i.id} className="hover:bg-surface-2">
                      <Td><Link href={`/finanzas/facturas/${i.id}`} className="font-medium hover:text-accent">{i.number}</Link></Td>
                      <Td className="text-sm">{cname.get(i.clientId)}</Td>
                      <Td className="tabular-nums">{fmtDate(i.issueDate)}</Td>
                      <Td className={`tabular-nums ${c.overdue ? "font-medium text-red-600" : ""}`}>{fmtDate(i.dueDate)}</Td>
                      <Td><InvoiceBadge s={c.status} /></Td>
                      <Td className="text-right tabular-nums">{money(i.amount, i.currency)}</Td>
                      <Td className="text-right tabular-nums">{money(c.paid, i.currency)}</Td>
                      <Td className="text-right tabular-nums font-medium">{c.balance > 0 ? money(c.balance, i.currency) : "—"}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {tab === "pagos" && (
        <Card>
          {pays.length === 0 ? <Empty title="No hay pagos en el período" /> : (
            <Table>
              <thead><tr><Th>Fecha</Th><Th>Cliente</Th><Th>Factura</Th><Th>Trabajo</Th><Th>Método</Th><Th>Referencia</Th><Th className="text-right">Importe</Th></tr></thead>
              <tbody>
                {pays.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-2">
                    <Td><Link href={`/finanzas/pagos/${p.id}`} className="font-medium tabular-nums hover:text-accent">{fmtDate(p.paidAt)}</Link></Td>
                    <Td className="text-sm">{cname.get(p.clientId)}</Td>
                    <Td className="text-sm">{p.invoiceId ? <Link className="text-accent" href={`/finanzas/facturas/${p.invoiceId}`}>{fd.invoices.find((i) => i.id === p.invoiceId)?.number}</Link> : "—"}</Td>
                    <Td className="font-mono text-xs">{p.jobId ? <Link className="text-accent" href={`/produccion/${p.jobId}`}>{jobCode.get(p.jobId)}</Link> : "—"}</Td>
                    <Td className="text-sm">{labelOf(PAYMENT_METHODS, p.method)}</Td>
                    <Td className="text-xs">{p.reference ?? "—"}</Td>
                    <Td className="text-right tabular-nums">{money(p.amount, p.currency)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {tab === "resumen" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Ingresos por cliente" subtitle="Facturado, cobrado y saldo en el período filtrado" />
            {byClient.length === 0 ? <Empty title="Sin movimientos" /> : (
              <Table>
                <thead><tr><Th>Cliente</Th><Th className="text-right">Facturado</Th><Th className="text-right">Cobrado</Th><Th className="text-right">Saldo</Th></tr></thead>
                <tbody>
                  {byClient.map((r) => (
                    <tr key={r.c.id}>
                      <Td><Link className="hover:text-accent" href={`/clientes/${r.c.id}`}>{r.c.name}</Link></Td>
                      <Td className="text-right tabular-nums"><MoneyTotals t={r.facturado} /></Td>
                      <Td className="text-right tabular-nums"><MoneyTotals t={r.cobrado} /></Td>
                      <Td className="text-right tabular-nums"><MoneyTotals t={r.pendiente} /></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Ingresos por mes (cobrado, ARS)" subtitle="Últimos 12 meses" />
            <div className="p-3">
              <BarsChart money data={byMonth.map((r) => ({ mes: r.mes, Cobrado: r.ARS, Facturado: r.fARS }))} xKey="mes" series={[{ key: "Facturado", label: "Facturado" }, { key: "Cobrado", label: "Cobrado" }]} />
            </div>
            <Table>
              <thead><tr><Th>Mes</Th><Th className="text-right">Facturado</Th><Th className="text-right">Cobrado</Th></tr></thead>
              <tbody>
                {byMonth.filter((r) => r.ARS || r.USD || r.fARS || r.fUSD).reverse().map((r) => (
                  <tr key={r.key}>
                    <Td>{r.mes}</Td>
                    <Td className="text-right tabular-nums"><MoneyTotals t={{ ARS: r.fARS, USD: r.fUSD }} /></Td>
                    <Td className="text-right tabular-nums"><MoneyTotals t={{ ARS: r.ARS, USD: r.USD }} /></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}
    </>
  );
}
