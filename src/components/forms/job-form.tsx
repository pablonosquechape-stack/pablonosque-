"use client";
import type { Job } from "@/db/schema";
import type { PickerOptions } from "@/lib/data";
import { ActionForm, FieldError, SubmitButton } from "@/components/client/forms";
import { Card, Field, Input, Select, Textarea, LinkButton } from "@/components/ui";
import { ClientProjectJobPicker } from "./pickers";
import { saveJob } from "@/app/actions/jobs";
import { APPROVAL_STATUSES, CONTENT_TYPES, CURRENCIES, JOB_DATE_FIELDS, PRODUCTION_STATUSES } from "@/lib/constants";

export function JobForm({ job, options, defaultClientId, today }: { job?: Job; options: PickerOptions; defaultClientId?: string; today: string }) {
  return (
    <ActionForm action={saveJob} className="space-y-4">
      {job && <input type="hidden" name="id" value={job.id} />}
      <Card className="p-4 sm:p-6">
        <h2 className="mb-4 text-sm font-semibold">Datos del video</h2>
        <ClientProjectJobPicker options={options} defaultClientId={job?.clientId ?? defaultClientId} defaultProjectId={job?.projectId} requireProject className="grid gap-3 sm:grid-cols-2" />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Nombre del video *" className="sm:col-span-2">
            <Input name="title" defaultValue={job?.title} required maxLength={300} />
            <FieldError name="title" />
          </Field>
          <Field label="Tipo de contenido">
            <Select name="contentType" defaultValue={job?.contentType ?? "reel"}>
              {CONTENT_TYPES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Descripción" className="sm:col-span-3">
            <Textarea name="description" defaultValue={job?.description ?? ""} rows={3} />
          </Field>
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <h2 className="mb-1 text-sm font-semibold">Estados (independientes entre sí)</h2>
        <p className="mb-4 text-xs text-muted">El estado de pago se calcula automáticamente con las facturas y pagos confirmados en Finanzas.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Estado de producción">
            <Select name="productionStatus" defaultValue={job?.productionStatus ?? "solicitado"}>
              {PRODUCTION_STATUSES.map((s, i) => (
                <option key={s.key} value={s.key}>
                  {i + 1}. {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Estado de aprobación">
            <Select name="approvalStatus" defaultValue={job?.approvalStatus ?? "sin_enviar"}>
              {APPROVAL_STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <h2 className="mb-1 text-sm font-semibold">Fechas</h2>
        <p className="mb-4 text-xs text-muted">Cada fecha cargada genera un hito en el historial. Las correcciones quedan registradas; nada se borra.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Fecha comprometida de entrega" hint="Para calendario y alertas de atraso">
            <Input type="date" name="dueDate" defaultValue={job?.dueDate ?? ""} />
          </Field>
          {JOB_DATE_FIELDS.map((f) => (
            <Field key={f.field} label={f.label}>
              <Input type="date" name={f.field} defaultValue={(job?.[f.field] as string | null) ?? (f.field === "requestedAt" && !job ? today : "")} />
              <FieldError name={f.field} />
            </Field>
          ))}
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <h2 className="mb-4 text-sm font-semibold">Precio y observaciones</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Precio acordado *">
            <Input name="price" inputMode="decimal" defaultValue={job ? Number(job.price).toString().replace(".", ",") : ""} placeholder="0,00" required />
            <FieldError name="price" />
          </Field>
          <Field label="Moneda">
            <Select name="currency" defaultValue={job?.currency ?? "ARS"}>
              {CURRENCIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Observaciones" className="sm:col-span-3">
            <Textarea name="notes" defaultValue={job?.notes ?? ""} rows={3} />
          </Field>
        </div>
      </Card>

      <div className="flex gap-2">
        <SubmitButton>{job ? "Guardar cambios" : "Crear trabajo"}</SubmitButton>
        <LinkButton href={job ? `/produccion/${job.id}` : "/produccion"} variant="ghost">
          Cancelar
        </LinkButton>
      </div>
    </ActionForm>
  );
}
