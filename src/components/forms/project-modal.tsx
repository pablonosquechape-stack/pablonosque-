"use client";
import type { Project } from "@/db/schema";
import { ActionForm, Modal, SubmitButton, FieldError } from "@/components/client/forms";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { saveProject } from "@/app/actions/clients";

export function ProjectModal({ clientId, project }: { clientId: string; project?: Project }) {
  return (
    <Modal
      title={project ? "Editar proyecto" : "Nuevo proyecto o canal"}
      trigger={(open) =>
        project ? (
          <Button variant="ghost" size="sm" onClick={open}>
            Editar
          </Button>
        ) : (
          <Button size="sm" onClick={open}>
            Agregar proyecto
          </Button>
        )
      }
    >
      {(close) => (
        <ActionForm action={saveProject} onSuccess={close} className="space-y-3">
          <input type="hidden" name="clientId" value={clientId} />
          {project && <input type="hidden" name="id" value={project.id} />}
          <Field label="Nombre del proyecto / canal *">
            <Input name="name" defaultValue={project?.name} required />
            <FieldError name="name" />
          </Field>
          <Field label="Plataforma">
            <Input name="platform" list="platforms" defaultValue={project?.platform ?? ""} placeholder="Instagram, YouTube, TikTok…" />
            <datalist id="platforms">
              {["Instagram", "YouTube", "TikTok", "Facebook", "Redes sociales", "Web", "Otro"].map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </Field>
          <Field label="Enlace del canal">
            <Input name="url" type="url" defaultValue={project?.url ?? ""} placeholder="https://" />
            <FieldError name="url" />
          </Field>
          <Field label="Descripción">
            <Textarea name="description" defaultValue={project?.description ?? ""} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={project?.active ?? true} /> Proyecto activo
          </label>
          <SubmitButton>Guardar</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}
