import { desc, isNotNull, ne, and, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, files, invoices, jobs, payments, projects } from "@/db/schema";
import { Card, CardHeader, PageHeader, Empty } from "@/components/ui";
import { ConfirmAction } from "@/components/client/forms";
import { purgeFile, restoreItem } from "@/app/actions/trash";
import { fmtDateTime, money, humanSize } from "@/lib/utils";

export const metadata = { title: "Papelera" };

export default async function TrashPage() {
  const groups = [
    { kind: "cliente", title: "Clientes", rows: (await db.select().from(clients).where(isNotNull(clients.deletedAt)).orderBy(desc(clients.deletedAt))).map((r) => ({ id: r.id, label: r.name, at: r.deletedAt })) },
    { kind: "proyecto", title: "Proyectos", rows: (await db.select().from(projects).where(isNotNull(projects.deletedAt)).orderBy(desc(projects.deletedAt))).map((r) => ({ id: r.id, label: r.name, at: r.deletedAt })) },
    { kind: "trabajo", title: "Trabajos", rows: (await db.select().from(jobs).where(isNotNull(jobs.deletedAt)).orderBy(desc(jobs.deletedAt))).map((r) => ({ id: r.id, label: `${r.code} · ${r.title}`, at: r.deletedAt })) },
    { kind: "factura", title: "Facturas", rows: (await db.select().from(invoices).where(isNotNull(invoices.deletedAt)).orderBy(desc(invoices.deletedAt))).map((r) => ({ id: r.id, label: `${r.number} · ${money(r.amount, r.currency)}`, at: r.deletedAt })) },
    { kind: "pago", title: "Pagos", rows: (await db.select().from(payments).where(isNotNull(payments.deletedAt)).orderBy(desc(payments.deletedAt))).map((r) => ({ id: r.id, label: `${r.paidAt} · ${money(r.amount, r.currency)}`, at: r.deletedAt })) },
    { kind: "archivo", title: "Archivos", rows: (await db.select().from(files).where(and(isNotNull(files.deletedAt), eq(files.status, "ready"), ne(files.storageKey, ""))).orderBy(desc(files.deletedAt))).map((r) => ({ id: r.id, label: `${r.originalName} (${humanSize(r.sizeBytes)})`, at: r.deletedAt })) },
  ];
  const total = groups.reduce((s, g) => s + g.rows.length, 0);
  return (
    <>
      <PageHeader title="Papelera" subtitle="Los elementos eliminados se pueden restaurar. Clientes, trabajos, facturas y pagos nunca se borran definitivamente para conservar la trazabilidad." />
      {total === 0 && <Card><Empty title="La papelera está vacía" /></Card>}
      <div className="space-y-4">
        {groups.filter((g) => g.rows.length).map((g) => (
          <Card key={g.kind}>
            <CardHeader title={`${g.title} (${g.rows.length})`} />
            <ul className="divide-y divide-border">
              {g.rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{r.label}</span>
                  <span className="text-xs text-muted">Eliminado {fmtDateTime(r.at)}</span>
                  <ConfirmAction action={restoreItem} fields={{ kind: g.kind, id: r.id }} variant="outline" confirm="¿Restaurar este elemento?">Restaurar</ConfirmAction>
                  {g.kind === "archivo" && (
                    <ConfirmAction action={purgeFile} fields={{ id: r.id }} confirm="¿Borrar DEFINITIVAMENTE el archivo? Esta acción no se puede deshacer (queda constancia en el registro de actividad).">Borrar definitivo</ConfirmAction>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
