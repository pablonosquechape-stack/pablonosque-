import { ExternalLink, Paperclip } from "lucide-react";
import type { FileRow, JobEvent } from "@/db/schema";
import { EVENT_TYPES, labelOf } from "@/lib/constants";
import { fmtDateTime } from "@/lib/utils";
import { FILE_CATEGORIES } from "@/lib/constants";

const dot: Record<string, string> = {
  solicitud: "bg-slate-400",
  cambio_estado: "bg-sky-500",
  cambio_aprobacion: "bg-amber-500",
  aprobacion_definitiva: "bg-emerald-500",
  aprobacion_cliente: "bg-emerald-500",
  guion_aprobado: "bg-emerald-500",
  entrega_final: "bg-emerald-600",
  primera_entrega: "bg-blue-500",
  correcciones: "bg-red-500",
  factura_emitida: "bg-violet-500",
  pago_registrado: "bg-emerald-600",
  archivo_adjunto: "bg-slate-500",
  comentario_cliente: "bg-amber-400",
};

export function Timeline({ events, files, users, showAuthor = true }: { events: JobEvent[]; files: FileRow[]; users: Map<string, string>; showAuthor?: boolean }) {
  if (!events.length) return <p className="py-8 text-center text-sm text-muted">Todavía no hay acontecimientos.</p>;
  return (
    <ol className="relative ml-3 border-l border-border">
      {events.map((e) => {
        const fs = files.filter((f) => f.eventId === e.id);
        return (
          <li key={e.id} className="mb-5 ml-5">
            <span className={`absolute -left-[7px] mt-1.5 h-3.5 w-3.5 rounded-full border-2 border-surface ${dot[e.type] ?? "bg-slate-400"}`} />
            <div className="flex flex-wrap items-baseline gap-x-2">
              <time className="text-xs font-medium tabular-nums text-muted">{fmtDateTime(e.occurredAt)}</time>
              <span className="text-xs text-muted">· {labelOf(EVENT_TYPES, e.type)}</span>
            </div>
            <p className="text-sm font-medium">{e.description}</p>
            {e.notes && <p className="mt-0.5 whitespace-pre-wrap text-sm text-muted">{e.notes}</p>}
            {e.externalUrl && (
              <a href={e.externalUrl} target="_blank" rel="noreferrer noopener" className="mt-0.5 inline-flex items-center gap-1 text-xs text-accent hover:underline">
                <ExternalLink size={12} /> {e.externalUrl.length > 60 ? e.externalUrl.slice(0, 60) + "…" : e.externalUrl}
              </a>
            )}
            {fs.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {fs.map((f) => (
                  <li key={f.id}>
                    <a href={`/api/files/${f.id}`} target="_blank" className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
                      <Paperclip size={12} /> {f.originalName} <span className="text-muted">({labelOf(FILE_CATEGORIES, f.category)})</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {showAuthor && (
              <p className="mt-0.5 text-[11px] text-muted">
                Registrado por {e.createdBy ? users.get(e.createdBy) ?? "usuario" : "sistema"} el {fmtDateTime(e.createdAt)}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
