"use client";
import * as React from "react";
import { useActionState } from "react";
import { ActionForm, Modal, SubmitButton } from "@/components/client/forms";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { Uploader } from "@/components/client/uploader";
import { APPROVAL_STATUSES, EVENT_TYPES, PRODUCTION_STATUSES } from "@/lib/constants";
import { addJobEvent, changeJobStatus } from "@/app/actions/jobs";

export function StatusChanger({ jobId, production, approval }: { jobId: string; production: string; approval: string }) {
  return (
    <ActionForm action={changeJobStatus} className="space-y-3">
      <input type="hidden" name="id" value={jobId} />
      <Field label="Estado de producción">
        <Select name="productionStatus" defaultValue={production} key={production}>
          {PRODUCTION_STATUSES.map((s, i) => (
            <option key={s.key} value={s.key}>{i + 1}. {s.label}</option>
          ))}
        </Select>
      </Field>
      <Field label="Estado de aprobación">
        <Select name="approvalStatus" defaultValue={approval} key={approval}>
          {APPROVAL_STATUSES.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </Select>
      </Field>
      <Field label="Observación del cambio (opcional)">
        <Input name="note" placeholder="Ej.: el cliente pidió cambiar la música" />
      </Field>
      <label className="flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" defaultChecked onChange={(e) => {
          const h = e.currentTarget.form?.querySelector<HTMLInputElement>('input[name="autoDate"]');
          if (h) h.value = e.currentTarget.checked ? "on" : "off";
        }} />
        Completar la fecha correspondiente si está vacía
      </label>
      <input type="hidden" name="autoDate" defaultValue="on" />
      <SubmitButton className="w-full">Actualizar estados</SubmitButton>
    </ActionForm>
  );
}

export function EventComposer({ jobId, now, today, maxMb }: { jobId: string; now: string; today: string; maxMb: number }) {
  return (
    <Modal title="Registrar acontecimiento" wide trigger={(open) => <Button size="sm" onClick={open}>Agregar acontecimiento</Button>}>
      {() => <EventForm jobId={jobId} now={now} today={today} maxMb={maxMb} />}
    </Modal>
  );
}

function EventForm({ jobId, now, today, maxMb }: { jobId: string; now: string; today: string; maxMb: number }) {
  const [state, action] = useActionState(addJobEvent, null);
  if (state?.ok && state.id)
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          ✔ Acontecimiento registrado. Si querés, adjuntá ahora los archivos que lo respaldan (capturas, video, comprobante…).
        </p>
        <Uploader hideAssociation compact today={today} maxMb={maxMb} fixed={{ jobId, eventId: state.id, addToHistory: false }} title="Adjuntar evidencias a este acontecimiento" />
      </div>
    );
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="jobId" value={jobId} />
      <Field label="Tipo de acontecimiento">
        <Select name="type" defaultValue="nota">
          {EVENT_TYPES.filter((e) => !["cambio_estado", "cambio_aprobacion", "archivo_adjunto", "comentario_cliente", "aprobacion_cliente"].includes(e.key)).map((e) => (
            <option key={e.key} value={e.key}>{e.label}</option>
          ))}
        </Select>
      </Field>
      <Field label="Fecha y hora">
        <Input type="datetime-local" name="occurredAt" defaultValue={now} required />
      </Field>
      <Field label="Descripción *" className="sm:col-span-2">
        <Input name="description" required placeholder="Ej.: Se envió la primera versión por WhatsApp" />
      </Field>
      <Field label="Enlace externo" className="sm:col-span-2">
        <Input name="externalUrl" type="url" placeholder="https://drive.google.com/… / https://youtu.be/…" />
      </Field>
      <Field label="Observaciones" className="sm:col-span-2">
        <Textarea name="notes" rows={2} />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="visibleToClient" defaultChecked /> Visible para el cliente en su portal
      </label>
      {state?.error && <p className="text-sm text-red-600 sm:col-span-2">{state.error}</p>}
      <div className="sm:col-span-2">
        <SubmitButton>Registrar</SubmitButton>
      </div>
    </form>
  );
}
