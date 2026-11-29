import type { ClientReport } from "@/lib/report";
import { Card, CardHeader, Table, Th, Td, Stat, Empty } from "@/components/ui";
import { MoneyTotals } from "@/components/money";
import { fmtDate, fmtDateTime, money } from "@/lib/utils";

/** Vista HTML del informe (misma información que el PDF). Sin notas internas. */
export function ReportView({ r }: { r: ClientReport }) {
  return (
    <div className="print-area space-y-4">
      <Card className="overflow-hidden">
        <div className="bg-[#0f2a4a] px-5 py-4 text-white">
          <p className="text-lg font-semibold">Informe de trabajos — {r.client.name}</p>
          <p className="text-sm text-sky-200">Período {fmtDate(r.from)} al {fmtDate(r.to)} · Generado {fmtDateTime(r.generatedAt)}</p>
        </div>
        <p className="px-5 py-2 text-xs text-muted">Proyectos: {r.projects.map((p) => p.name).join(" · ") || "—"}</p>
      </Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
        <Stat label="Solicitados" value={r.summary.solicitados} />
        <Stat label="Terminados" value={r.summary.terminados} />
        <Stat label="Entregados" value={r.summary.entregados} tone="green" />
        <Stat label="Aprobados" value={r.summary.aprobados} tone="green" />
        <Stat label="Pend. aprobación" value={r.summary.pendientesAprobacion} tone="amber" />
        <Stat label="Facturado" value={<MoneyTotals t={r.totals.facturado} className="text-sm" />} />
        <Stat label="Cobrado" value={<MoneyTotals t={r.totals.cobrado} className="text-sm" />} tone="green" />
        <Stat label="Saldo pendiente" value={<MoneyTotals t={r.totals.saldo} className="text-sm" />} tone="red" />
      </div>
      <Card>
        <CardHeader title="Trabajos" />
        {r.jobs.length === 0 ? <Empty title="Sin trabajos en el período" /> : (
          <Table>
            <thead><tr><Th>Código</Th><Th>Video</Th><Th>Solicitado</Th><Th>Entrega comp.</Th><Th>Entrega final</Th><Th>Producción</Th><Th>Aprobación</Th><Th>Pago</Th><Th className="text-right">Precio</Th><Th className="text-right">Saldo</Th></tr></thead>
            <tbody>
              {r.jobs.map((j) => (
                <tr key={j.code}>
                  <Td className="font-mono text-xs">{j.code}</Td>
                  <Td>{j.title}<p className="text-xs text-muted">{j.project} · {j.type}</p></Td>
                  <Td className="tabular-nums">{fmtDate(j.requestedAt)}</Td>
                  <Td className="tabular-nums">{fmtDate(j.dueDate)}</Td>
                  <Td className="tabular-nums">{fmtDate(j.finalDeliveryAt)}</Td>
                  <Td className="text-sm">{j.production}</Td>
                  <Td className="text-sm">{j.approval}</Td>
                  <Td className="text-sm">{j.billing}</Td>
                  <Td className="text-right tabular-nums">{money(j.price, j.currency)}</Td>
                  <Td className="text-right tabular-nums">{money(j.balance, j.currency)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Facturas emitidas" />
          {r.invoices.length === 0 ? <Empty title="Sin facturas en el período" /> : (
            <Table>
              <thead><tr><Th>Número</Th><Th>Emisión</Th><Th>Estado</Th><Th className="text-right">Importe</Th><Th className="text-right">Saldo</Th></tr></thead>
              <tbody>{r.invoices.map((i) => <tr key={i.number}><Td>{i.number}</Td><Td>{fmtDate(i.issueDate)}</Td><Td className="text-sm">{i.status}</Td><Td className="text-right tabular-nums">{money(i.amount, i.currency)}</Td><Td className="text-right tabular-nums">{money(i.balance, i.currency)}</Td></tr>)}</tbody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Pagos recibidos" />
          {r.payments.length === 0 ? <Empty title="Sin pagos en el período" /> : (
            <Table>
              <thead><tr><Th>Fecha</Th><Th>Método</Th><Th>Factura</Th><Th className="text-right">Importe</Th></tr></thead>
              <tbody>{r.payments.map((p, k) => <tr key={k}><Td>{fmtDate(p.paidAt)}</Td><Td className="text-sm">{p.method}</Td><Td>{p.invoice || "—"}</Td><Td className="text-right tabular-nums">{money(p.amount, p.currency)}</Td></tr>)}</tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
