import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getClientsWithProjects } from "@/lib/data";
import { Badge, Card, CardHeader, Field, Input, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/client/forms";
import { changeOwnPassword, createUser, resetPassword, toggleUser } from "@/app/actions/users";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Usuarios y accesos" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const cs = await getClientsWithProjects();
  const cname = new Map(cs.map((c) => [c.id, c.name]));
  const list = await db.select().from(users).where(sp.cliente ? eq(users.clientId, sp.cliente) : undefined).orderBy(asc(users.role), asc(users.name));
  return (
    <>
      <PageHeader title="Usuarios y accesos" subtitle="Administradores (acceso total) y clientes (solo ven su propia información en el portal)" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Usuarios" />
          <Table>
            <thead><tr><Th>Usuario</Th><Th>Rol</Th><Th>Último ingreso</Th><Th>Estado</Th><Th /></tr></thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id}>
                  <Td><p className="font-medium">{u.name}</p><p className="text-xs text-muted">{u.email}</p></Td>
                  <Td>{u.role === "admin" ? <Badge tone="navy">Administrador</Badge> : <Badge tone="blue">Cliente · {cname.get(u.clientId ?? "")}</Badge>}</Td>
                  <Td className="text-xs">{fmtDateTime(u.lastLoginAt)}</Td>
                  <Td>{u.active ? <Badge tone="green">Activo</Badge> : <Badge>Inactivo</Badge>}</Td>
                  <Td>
                    <div className="flex flex-wrap justify-end gap-2">
                      <ActionForm action={resetPassword} className="flex gap-1">
                        <input type="hidden" name="id" value={u.id} />
                        <input name="password" type="password" placeholder="Nueva contraseña" minLength={10} required className="h-8 w-36 rounded border border-border bg-surface px-2 text-xs" autoComplete="new-password" />
                        <SubmitButton size="sm" variant="outline">Cambiar</SubmitButton>
                      </ActionForm>
                      {u.id !== me.id && (
                        <ConfirmAction action={toggleUser} fields={{ id: u.id }} variant={u.active ? "ghost" : "outline"} confirm={u.active ? `¿Desactivar el acceso de ${u.email}? Se cerrarán sus sesiones.` : `¿Reactivar el acceso de ${u.email}?`}>
                          {u.active ? "Desactivar" : "Activar"}
                        </ConfirmAction>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="mb-3 text-sm font-semibold">Nuevo usuario</h3>
            <ActionForm action={createUser} resetOnSuccess className="space-y-3">
              <Field label="Nombre"><Input name="name" required /></Field>
              <Field label="Correo"><Input name="email" type="email" required autoComplete="off" /></Field>
              <Field label="Contraseña inicial (mín. 10)"><Input name="password" type="password" minLength={10} required autoComplete="new-password" /></Field>
              <Field label="Rol">
                <Select name="role" defaultValue={sp.cliente ? "client" : "client"}>
                  <option value="client">Cliente (portal de consulta)</option>
                  <option value="admin">Administrador</option>
                </Select>
              </Field>
              <Field label="Cliente (si el rol es cliente)">
                <Select name="clientId" defaultValue={sp.cliente ?? ""}>
                  <option value="">—</option>
                  {cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <SubmitButton className="w-full">Crear usuario</SubmitButton>
            </ActionForm>
          </Card>
          <Card className="p-4">
            <h3 className="mb-1 text-sm font-semibold">Respaldo de datos</h3>
            <p className="mb-3 text-xs text-muted">Descarga todos los registros en JSON (sin contraseñas). Los archivos se respaldan con <code>npm run backup</code> en el servidor o con el respaldo del bucket.</p>
            <a href="/api/backup" className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm hover:bg-surface-2">Descargar respaldo</a>
          </Card>
          <Card className="p-4">
            <h3 className="mb-3 text-sm font-semibold">Mi contraseña</h3>
            <ActionForm action={changeOwnPassword} resetOnSuccess className="space-y-3">
              <Field label="Contraseña actual"><Input name="current" type="password" required autoComplete="current-password" /></Field>
              <Field label="Nueva contraseña"><Input name="password" type="password" minLength={10} required autoComplete="new-password" /></Field>
              <Field label="Repetir nueva contraseña"><Input name="confirm" type="password" minLength={10} required autoComplete="new-password" /></Field>
              <SubmitButton className="w-full" variant="outline">Actualizar</SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
