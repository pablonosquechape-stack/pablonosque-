import Link from "next/link";
import { getClientsWithProjects, getFinanceData } from "@/lib/data";
import { Card, PageHeader, LinkButton, Table, Th, Td, Empty, Badge } from "@/components/ui";
import { MoneyTotals } from "@/components/money";
import { addTo, type CurrencyTotals } from "@/lib/finance";

export const metadata = { title: "Clientes y proyectos" };

export default async function ClientsPage() {
  const cs = await getClientsWithProjects();
  const fd = await getFinanceData();
  return (
    <>
      <PageHeader title="Clientes y proyectos" subtitle={`${cs.length} clientes`} actions={<LinkButton href="/clientes/nuevo">Nuevo cliente</LinkButton>} />
      <Card>
        {cs.length === 0 ? (
          <Empty title="Todavía no hay clientes" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Cliente</Th>
                <Th>Contacto</Th>
                <Th>Proyectos / canales</Th>
                <Th className="text-right">Trabajos</Th>
                <Th className="text-right">Saldo pendiente</Th>
              </tr>
            </thead>
            <tbody>
              {cs.map((c) => {
                const js = fd.jobs.filter((j) => j.clientId === c.id);
                const pend: CurrencyTotals = {};
                js.forEach((j) => addTo(pend, j.currency, fd.jobCalc.get(j.id)!.balance));
                return (
                  <tr key={c.id} className="hover:bg-surface-2">
                    <Td>
                      <Link href={`/clientes/${c.id}`} className="font-medium hover:text-accent">
                        {c.name}
                      </Link>
                      {c.tradeName && <p className="text-xs text-muted">{c.tradeName}</p>}
                    </Td>
                    <Td className="text-sm">
                      {c.contactName ?? "—"}
                      <p className="text-xs text-muted">{[c.phone, c.email].filter(Boolean).join(" · ")}</p>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {c.projects.map((p) => (
                          <Badge key={p.id} tone={p.active ? "blue" : "gray"}>
                            {p.name}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td className="text-right tabular-nums">{js.length}</Td>
                    <Td className="text-right tabular-nums">
                      <MoneyTotals t={pend} />
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
