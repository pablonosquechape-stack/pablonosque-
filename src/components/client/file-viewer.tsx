"use client";
import * as React from "react";
import { Download, Link2, Pencil, Eye, FileText, Film, Music, Image as ImageIcon, File as FileIcon } from "lucide-react";
import type { PickerOptions } from "@/lib/data";
import { ActionForm, ConfirmAction, Modal, SubmitButton } from "@/components/client/forms";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { ClientProjectJobPicker } from "@/components/forms/pickers";
import { FILE_CATEGORIES, labelOf } from "@/lib/constants";
import { isPreviewable, kindOf } from "@/lib/file-types";
import { createShareLink, deleteFile, updateFile } from "@/app/actions/files";
import { fmtDate, humanSize } from "@/lib/utils";

export type FileCardData = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  category: string;
  documentDate: string | null;
  uploadedAt: string;
  description: string | null;
  clientId: string | null;
  projectId: string | null;
  jobId: string | null;
  visibleToClient: boolean;
  context?: string; // texto: cliente · trabajo
  sha256?: string | null;
};

export function FilePreview({ f, className }: { f: Pick<FileCardData, "id" | "mimeType" | "originalName">; className?: string }) {
  const src = `/api/files/${f.id}`;
  const k = kindOf(f.mimeType);
  if (!isPreviewable(f.mimeType))
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted">
        <FileIcon size={40} />
        Este formato no se puede previsualizar en el navegador.
        <a className="text-accent underline" href={`${src}?download=1`}>
          Descargar el archivo original
        </a>
      </div>
    );
  if (k === "image")
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={f.originalName} className={className ?? "mx-auto max-h-[70vh] rounded-lg"} />;
  if (k === "video")
    return (
      <div>
        <video src={src} controls playsInline preload="metadata" className={className ?? "mx-auto max-h-[70vh] w-full rounded-lg bg-black"} />
        {f.mimeType === "video/quicktime" && <p className="mt-2 text-xs text-muted">Los .MOV se reproducen en Safari y en la mayoría de Chrome; si no se ve, descargá el original.</p>}
      </div>
    );
  if (k === "audio") return <audio src={src} controls className="w-full" />;
  return <iframe src={src} title={f.originalName} className={className ?? "h-[70vh] w-full rounded-lg border border-border bg-white"} />;
}

function ThumbIcon({ mime }: { mime: string }) {
  const k = kindOf(mime);
  const I = k === "video" ? Film : k === "audio" ? Music : k === "image" ? ImageIcon : FileText;
  return <I size={28} className="text-muted" />;
}

function ShareButton({ id }: { id: string }) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [hours, setHours] = React.useState("24");
  const [err, setErr] = React.useState<string | null>(null);
  return (
    <Modal title="Enlace temporal seguro" trigger={(open) => <Button size="sm" variant="ghost" onClick={open} title="Compartir enlace temporal"><Link2 size={14} /></Button>}>
      {() => (
        <div className="space-y-3 text-sm">
          <p className="text-muted">Genera un enlace firmado que permite ver o descargar este archivo sin iniciar sesión, solo hasta que venza.</p>
          <div className="flex gap-2">
            <Select value={hours} onChange={(e) => setHours(e.target.value)}>
              <option value="1">Vence en 1 hora</option>
              <option value="24">Vence en 24 horas</option>
              <option value="72">Vence en 3 días</option>
              <option value="168">Vence en 7 días</option>
            </Select>
            <Button
              type="button"
              onClick={async () => {
                const r = await createShareLink(id, Number(hours));
                if (r.url) setUrl(r.url);
                else setErr(r.error ?? "Error");
              }}
            >
              Generar
            </Button>
          </div>
          {err && <p className="text-red-600">{err}</p>}
          {url && (
            <div className="space-y-2">
              <Input readOnly value={url} onFocus={(e) => e.target.select()} />
              <Button type="button" variant="outline" size="sm" onClick={() => navigator.clipboard?.writeText(url)}>
                Copiar enlace
              </Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function EditFile({ f, options }: { f: FileCardData; options: PickerOptions }) {
  return (
    <Modal title="Datos del archivo" trigger={(open) => <Button size="sm" variant="ghost" onClick={open} title="Editar datos"><Pencil size={14} /></Button>}>
      {(close) => (
        <ActionForm action={updateFile} onSuccess={close} className="space-y-3">
          <input type="hidden" name="id" value={f.id} />
          <p className="truncate text-sm font-medium">{f.originalName}</p>
          <ClientProjectJobPicker options={options} withJob requireClient={false} defaultClientId={f.clientId} defaultProjectId={f.projectId} defaultJobId={f.jobId} className="grid gap-3" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Categoría">
              <Select name="category" defaultValue={f.category}>
                {FILE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </Select>
            </Field>
            <Field label="Fecha del documento">
              <Input type="date" name="documentDate" defaultValue={f.documentDate ?? ""} />
            </Field>
          </div>
          <Field label="Descripción">
            <Textarea name="description" defaultValue={f.description ?? ""} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="visibleToClient" defaultChecked={f.visibleToClient} /> Visible para el cliente en su portal
          </label>
          <SubmitButton>Guardar</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}

export function FileCard({ f, options, readOnly }: { f: FileCardData; options?: PickerOptions; readOnly?: boolean }) {
  const k = kindOf(f.mimeType);
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface">
      <Modal
        wide
        title={f.originalName}
        trigger={(open) => (
          <button type="button" onClick={open} className="group relative grid aspect-video place-items-center overflow-hidden bg-surface-2" title="Ver">
            {k === "image" && isPreviewable(f.mimeType) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/files/${f.id}`} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : k === "video" ? (
              <>
                <video src={`/api/files/${f.id}#t=0.5`} preload="metadata" muted className="h-full w-full object-cover" />
                <span className="absolute grid h-10 w-10 place-items-center rounded-full bg-black/60 text-white">▶</span>
              </>
            ) : (
              <ThumbIcon mime={f.mimeType} />
            )}
            <span className="absolute inset-0 hidden place-items-center bg-black/30 text-white group-hover:grid"><Eye size={22} /></span>
          </button>
        )}
      >
        {() => (
          <div className="space-y-3">
            <FilePreview f={f} />
            <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
              <dt className="text-muted">Categoría</dt><dd>{labelOf(FILE_CATEGORIES, f.category)}</dd>
              <dt className="text-muted">Fecha del documento</dt><dd>{fmtDate(f.documentDate)}</dd>
              <dt className="text-muted">Fecha de carga</dt><dd>{f.uploadedAt}</dd>
              <dt className="text-muted">Tamaño</dt><dd>{humanSize(f.sizeBytes)}</dd>
              {f.context && (<><dt className="text-muted">Expediente</dt><dd>{f.context}</dd></>)}
              {f.sha256 && (<><dt className="text-muted">Huella SHA-256</dt><dd className="break-all font-mono text-[10px]">{f.sha256}</dd></>)}
              {f.description && (<><dt className="text-muted">Descripción</dt><dd className="whitespace-pre-wrap">{f.description}</dd></>)}
            </dl>
          </div>
        )}
      </Modal>
      <div className="flex flex-1 flex-col gap-1 p-2">
        <p className="truncate text-xs font-medium" title={f.originalName}>{f.originalName}</p>
        <p className="text-[11px] text-muted">{labelOf(FILE_CATEGORIES, f.category)} · {fmtDate(f.documentDate)} · {humanSize(f.sizeBytes)}</p>
        {f.context && <p className="truncate text-[11px] text-muted" title={f.context}>{f.context}</p>}
        <div className="mt-auto flex items-center gap-0.5 pt-1">
          <a href={`/api/files/${f.id}?download=1`} className="rounded-lg p-2 text-fg hover:bg-surface-2" title="Descargar original"><Download size={14} /></a>
          {!readOnly && (
            <>
              <ShareButton id={f.id} />
              {options && <EditFile f={f} options={options} />}
              <ConfirmAction action={deleteFile} fields={{ id: f.id }} variant="ghost" confirm={`¿Enviar "${f.originalName}" a la papelera? Podrás restaurarlo.`}>✕</ConfirmAction>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function FileGrid({ files, options, readOnly }: { files: FileCardData[]; options?: PickerOptions; readOnly?: boolean }) {
  if (!files.length) return <p className="py-8 text-center text-sm text-muted">No hay archivos cargados.</p>;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {files.map((f) => <FileCard key={f.id} f={f} options={options} readOnly={readOnly} />)}
    </div>
  );
}
