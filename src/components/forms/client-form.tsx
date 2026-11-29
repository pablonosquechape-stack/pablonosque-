import type { Client } from "@/db/schema";
import { ActionForm, FieldError, SubmitButton } from "@/components/client/forms";
import { Card, Field, Input, Textarea, LinkButton } from "@/components/ui";
import { saveClient } from "@/app/actions/clients";

export function ClientForm({ client }: { client?: Client }) {
  return (
    <Card className="p-4 sm:p-6">
      <ActionForm action={saveClient} className="grid gap-4 sm:grid-cols-2">
        {client && <input type="hidden" name="id" value={client.id} />}
        <Field label="Nombre del cliente *">
          <Input name="name" defaultValue={client?.name} required maxLength={200} />
          <FieldError name="name" />
        </Field>
        <Field label="Nombre comercial">
          <Input name="tradeName" defaultValue={client?.tradeName ?? ""} />
        </Field>
        <Field label="Persona de contacto">
          <Input name="contactName" defaultValue={client?.contactName ?? ""} />
        </Field>
        <Field label="Teléfono">
          <Input name="phone" type="tel" defaultValue={client?.phone ?? ""} />
        </Field>
        <Field label="Correo electrónico" className="sm:col-span-2">
          <Input name="email" type="email" defaultValue={client?.email ?? ""} />
          <FieldError name="email" />
        </Field>
        <Field label="Observaciones" className="sm:col-span-2">
          <Textarea name="notes" defaultValue={client?.notes ?? ""} rows={3} />
        </Field>
        <fieldset className="rounded-lg border border-border p-3 sm:col-span-2">
          <legend className="px-1 text-xs font-medium text-muted">Portal del cliente (consulta de solo lectura)</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="portalCanComment" defaultChecked={client?.portalCanComment ?? true} /> Puede dejar comentarios en sus trabajos
          </label>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" name="portalCanApprove" defaultChecked={client?.portalCanApprove ?? false} /> Puede registrar aprobaciones y pedir correcciones desde el portal
          </label>
        </fieldset>
        <div className="flex gap-2 sm:col-span-2">
          <SubmitButton>{client ? "Guardar cambios" : "Crear cliente"}</SubmitButton>
          <LinkButton href={client ? `/clientes/${client.id}` : "/clientes"} variant="ghost">
            Cancelar
          </LinkButton>
        </div>
      </ActionForm>
    </Card>
  );
}
