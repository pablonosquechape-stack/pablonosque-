"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { UploadCloud, ClipboardPaste, X, CheckCircle2, AlertCircle, FileText, Film, Music, Image as ImageIcon, Loader2 } from "lucide-react";
import type { PickerOptions } from "@/lib/data";
import { FILE_CATEGORIES, type FileCategory } from "@/lib/constants";
import { ACCEPT_ATTR, kindOf, validateFileName } from "@/lib/file-types";
import { ClientProjectJobPicker } from "@/components/forms/pickers";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { cn, humanSize } from "@/lib/utils";

type Item = {
  key: string;
  file: File;
  preview?: string;
  category: FileCategory;
  description: string;
  documentDate: string;
  status: "queued" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
  fileId?: string;
};

export type UploadedFile = { id: string; originalName: string; mimeType: string; category: string };

function guessCategory(f: File, fallback: FileCategory): FileCategory {
  if (fallback !== "otros") return fallback;
  const v = validateFileName(f.name);
  const mime = v.ok ? v.mime : f.type;
  const k = kindOf(mime);
  if (k === "video") return "video_final";
  if (k === "audio") return "material_original";
  if (k === "image") return "captura_conversacion";
  if (k === "text" || mime.includes("word") || mime.includes("opendocument")) return "guion";
  return "otros";
}

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Normaliza archivos pegados (las capturas llegan como "image.png") */
function normalizePasted(f: File, i: number) {
  const ext = (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
  const generic = !f.name || /^image\.(png|jpe?g|gif|webp)$/i.test(f.name);
  return generic ? new File([f], `captura-${stamp()}${i ? "-" + i : ""}.${ext}`, { type: f.type, lastModified: Date.now() }) : f;
}

function uploadOne(item: Item, meta: Record<string, unknown>, onProgress: (p: number) => void) {
  return new Promise<{ ok: boolean; error?: string; file?: UploadedFile }>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", "/api/upload");
    const json = JSON.stringify({ ...meta, name: item.file.name, size: item.file.size });
    xhr.setRequestHeader("x-file-meta", btoa(String.fromCharCode(...new TextEncoder().encode(json))));
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let body: { ok?: boolean; error?: string; file?: UploadedFile } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && body.ok) resolve({ ok: true, file: body.file });
      else resolve({ ok: false, error: body.error ?? `Error ${xhr.status}` });
    };
    xhr.onerror = () => resolve({ ok: false, error: "Error de red. Revisá la conexión e intentá de nuevo." });
    xhr.send(item.file);
  });
}

export function Uploader({
  options,
  fixed,
  defaultCategory = "otros",
  today,
  compact,
  onUploaded,
  hideAssociation,
  title = "Arrastrá archivos aquí, pegá una imagen (Ctrl+V) o elegilos desde tu equipo",
  maxMb,
}: {
  options?: PickerOptions;
  fixed?: { clientId?: string | null; projectId?: string | null; jobId?: string | null; invoiceId?: string | null; paymentId?: string | null; eventId?: string | null; addToHistory?: boolean };
  defaultCategory?: FileCategory;
  today: string;
  compact?: boolean;
  onUploaded?: (files: UploadedFile[]) => void;
  hideAssociation?: boolean;
  title?: string;
  maxMb: number;
}) {
  const router = useRouter();
  const [items, setItems] = React.useState<Item[]>([]);
  const [drag, setDrag] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [category, setCategory] = React.useState<FileCategory>(defaultCategory);
  const [docDate, setDocDate] = React.useState(today);
  const [description, setDescription] = React.useState("");
  const [visible, setVisible] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const assocRef = React.useRef<HTMLDivElement>(null);

  const add = React.useCallback(
    (list: File[] | FileList) => {
      const arr = Array.from(list);
      const next: Item[] = [];
      const rejected: string[] = [];
      for (const f of arr) {
        const v = validateFileName(f.name);
        if (!v.ok) {
          rejected.push(`${f.name}: ${v.error}`);
          continue;
        }
        if (f.size > maxMb * 1024 * 1024) {
          rejected.push(`${f.name}: supera ${maxMb} MB`);
          continue;
        }
        const k = kindOf(v.mime);
        next.push({
          key: crypto.randomUUID(),
          file: f,
          preview: k === "image" || k === "video" ? URL.createObjectURL(f) : undefined,
          category: guessCategory(f, category),
          description: "",
          documentDate: "",
          status: "queued",
          progress: 0,
        });
      }
      setItems((prev) => [...prev, ...next]);
      setMsg(rejected.length ? "No se agregaron: " + rejected.join(" · ") : null);
    },
    [category, maxMb],
  );

  // Pegar desde el portapapeles en cualquier parte de la página
  React.useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const fs = Array.from(e.clipboardData?.files ?? []);
      if (!fs.length) return; // texto normal: no interferir
      if (target && (target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && (target as HTMLInputElement).type === "text")) && !fs.length) return;
      e.preventDefault();
      add(fs.map(normalizePasted));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [add]);

  async function pasteButton() {
    try {
      if (!navigator.clipboard?.read) throw new Error();
      const clip = await navigator.clipboard.read();
      const fs: File[] = [];
      for (const it of clip) {
        const type = it.types.find((t) => t.startsWith("image/"));
        if (type) {
          const blob = await it.getType(type);
          fs.push(normalizePasted(new File([blob], "image." + type.split("/")[1], { type }), fs.length));
        }
      }
      if (!fs.length) setMsg("El portapapeles no contiene imágenes. Copiá la imagen (no el archivo) y probá de nuevo, o usá Ctrl+V / ⌘+V.");
      else add(fs);
    } catch {
      setMsg("Tu navegador no permite leer el portapapeles con un botón. Usá Ctrl+V (⌘+V en Mac) sobre esta página.");
    }
  }

  const update = (key: string, patch: Partial<Item>) => setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const remove = (key: string) =>
    setItems((prev) => {
      const it = prev.find((i) => i.key === key);
      if (it?.preview) URL.revokeObjectURL(it.preview);
      return prev.filter((i) => i.key !== key);
    });

  async function uploadAll() {
    const queued = items.filter((i) => i.status === "queued" || i.status === "error");
    if (!queued.length) return;
    let assoc: Record<string, string | null> = {};
    if (!hideAssociation && assocRef.current) {
      const get = (n: string) => (assocRef.current!.querySelector(`[name="${n}"]`) as HTMLSelectElement | null)?.value || null;
      assoc = { clientId: get("clientId"), projectId: get("projectId"), jobId: get("jobId") };
    }
    setBusy(true);
    setMsg(null);
    const done: UploadedFile[] = [];
    for (const it of queued) {
      update(it.key, { status: "uploading", progress: 0, error: undefined });
      const meta = {
        ...assoc,
        ...Object.fromEntries(Object.entries(fixed ?? {}).filter(([, v]) => v !== undefined && v !== null)),
        category: it.category,
        documentDate: it.documentDate || docDate || null,
        description: it.description || description || null,
        visibleToClient: visible,
      };
      const r = await uploadOne(it, meta, (p) => update(it.key, { progress: p }));
      if (r.ok && r.file) {
        update(it.key, { status: "done", progress: 100, fileId: r.file.id });
        done.push(r.file);
      } else update(it.key, { status: "error", error: r.error });
    }
    setBusy(false);
    if (done.length) {
      setMsg(`✔ ${done.length} archivo(s) guardado(s) correctamente.`);
      onUploaded?.(done);
      router.refresh();
    }
  }

  const pending = items.filter((i) => i.status !== "done").length;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files.length) add(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-surface-2 text-center transition",
          compact ? "px-4 py-6" : "px-6 py-10",
          drag && "border-accent bg-sky-50 dark:bg-sky-950/40",
        )}
      >
        <UploadCloud className="text-accent" size={compact ? 28 : 40} />
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted">Imágenes, PDF, videos (MP4, MOV…), audio, Word y textos · hasta {maxMb >= 1024 ? `${(maxMb / 1024).toFixed(0)} GB` : `${maxMb} MB`} por archivo</p>
        <div className="mt-1 flex flex-wrap justify-center gap-2" onClick={(e) => e.stopPropagation()}>
          <Button type="button" size="sm" onClick={() => inputRef.current?.click()}>
            Elegir archivos
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={pasteButton}>
            <ClipboardPaste size={14} /> Pegar imagen
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTR}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {msg && <p className={cn("rounded-lg px-3 py-2 text-sm", msg.startsWith("✔") ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200")}>{msg}</p>}

      {items.length > 0 && (
        <>
          {!hideAssociation && options && (
            <div ref={assocRef} className="rounded-xl border border-border p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">¿A qué expediente pertenecen?</p>
              <ClientProjectJobPicker options={options} withJob requireClient={false} defaultClientId={fixed?.clientId} defaultJobId={fixed?.jobId} />
            </div>
          )}
          <div className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-3">
            <Field label="Tipo / categoría (para todos)">
              <Select
                value={category}
                onChange={(e) => {
                  const c = e.target.value as FileCategory;
                  setCategory(c);
                  setItems((prev) => prev.map((i) => (i.status === "done" ? i : { ...i, category: c })));
                }}
              >
                {FILE_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Fecha del documento">
              <Input type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} />
            </Field>
            <Field label="Visibilidad">
              <label className="flex h-10 items-center gap-2 text-sm">
                <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Visible para el cliente en su portal
              </label>
            </Field>
            <Field label="Descripción (para todos, opcional)" className="sm:col-span-3">
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ej.: Entrega final enviada por WhatsApp" />
            </Field>
          </div>

          <ul className="space-y-2">
            {items.map((it) => {
              const v = validateFileName(it.file.name);
              const k = kindOf(v.ok ? v.mime : it.file.type);
              const Icon = k === "video" ? Film : k === "audio" ? Music : k === "image" ? ImageIcon : FileText;
              return (
                <li key={it.key} className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-2 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-2">
                      {it.preview && k === "image" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={it.preview} alt="" className="h-full w-full object-cover" />
                      ) : it.preview && k === "video" ? (
                        <video src={it.preview} muted className="h-full w-full object-cover" />
                      ) : (
                        <Icon size={22} className="text-muted" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{it.file.name}</p>
                      <p className="text-xs text-muted">{humanSize(it.file.size)}</p>
                      {it.status === "uploading" && (
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-surface-2">
                          <div className="h-full bg-accent transition-all" style={{ width: `${it.progress}%` }} />
                        </div>
                      )}
                      {it.status === "error" && <p className="text-xs text-red-600">{it.error}</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Categoría"
                      disabled={it.status === "done" || busy}
                      className="h-8 rounded-lg border border-border bg-surface px-2 text-xs"
                      value={it.category}
                      onChange={(e) => update(it.key, { category: e.target.value as FileCategory })}
                    >
                      {FILE_CATEGORIES.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      aria-label="Fecha del documento (este archivo)"
                      title="Fecha del documento (si difiere)"
                      disabled={it.status === "done" || busy}
                      className="h-8 rounded-lg border border-border bg-surface px-2 text-xs"
                      value={it.documentDate}
                      onChange={(e) => update(it.key, { documentDate: e.target.value })}
                    />
                    <input
                      aria-label="Descripción (este archivo)"
                      placeholder="Descripción"
                      disabled={it.status === "done" || busy}
                      className="h-8 w-40 rounded-lg border border-border bg-surface px-2 text-xs"
                      value={it.description}
                      onChange={(e) => update(it.key, { description: e.target.value })}
                    />
                    {it.status === "done" ? (
                      <CheckCircle2 size={20} className="text-emerald-600" />
                    ) : it.status === "uploading" ? (
                      <Loader2 size={20} className="animate-spin text-accent" />
                    ) : it.status === "error" ? (
                      <AlertCircle size={20} className="text-red-600" />
                    ) : null}
                    {it.status !== "uploading" && it.status !== "done" && (
                      <button type="button" onClick={() => remove(it.key)} className="rounded p-1 text-muted hover:bg-surface-2" aria-label="Quitar">
                        <X size={16} />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={uploadAll} disabled={busy || pending === 0}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <UploadCloud size={16} />}
              {busy ? "Subiendo…" : `Guardar ${pending} archivo(s)`}
            </Button>
            {items.some((i) => i.status === "done") && !busy && (
              <Button type="button" variant="ghost" onClick={() => setItems((prev) => prev.filter((i) => i.status !== "done"))}>
                Limpiar lista
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
