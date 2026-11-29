"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PRODUCTION_STATUSES } from "@/lib/constants";
import { changeJobStatus } from "@/app/actions/jobs";
import { cn } from "@/lib/utils";

export type KanbanCard = {
  id: string;
  code: string;
  title: string;
  client: string;
  project: string;
  status: string;
  approval: string;
  approvalLabel: string;
  billingLabel: string;
  due: string | null;
  late: boolean;
};

export function Kanban({ cards }: { cards: KanbanCard[] }) {
  const router = useRouter();
  const [items, setItems] = React.useState(cards);
  const [over, setOver] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => setItems(cards), [cards]);

  async function move(id: string, status: string) {
    const prev = items;
    const card = items.find((c) => c.id === id);
    if (!card || card.status === status) return;
    setItems(items.map((c) => (c.id === id ? { ...c, status } : c)));
    const fd = new FormData();
    fd.set("id", id);
    fd.set("productionStatus", status);
    const r = await changeJobStatus(null, fd);
    if (r?.error) {
      setItems(prev);
      setError(r.error);
    } else router.refresh();
  }

  return (
    <div>
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      <p className="mb-2 text-xs text-muted">Arrastrá las tarjetas entre columnas (o usá el selector de cada tarjeta) para cambiar el estado de producción. Cada cambio queda en el historial.</p>
      <div className="flex gap-3 overflow-x-auto pb-4">
        {PRODUCTION_STATUSES.map((s, idx) => {
          const col = items.filter((c) => c.status === s.key);
          return (
            <div
              key={s.key}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(s.key);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                move(e.dataTransfer.getData("text/plain"), s.key);
              }}
              className={cn("flex w-64 shrink-0 flex-col rounded-xl border border-border bg-surface-2 p-2", over === s.key && "border-accent ring-2 ring-accent/30")}
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="text-xs font-semibold">
                  <span className="text-muted">{idx + 1}.</span> {s.label}
                </p>
                <span className="rounded-full bg-surface px-2 text-xs text-muted">{col.length}</span>
              </div>
              <div className="flex min-h-16 flex-col gap-2">
                {col.map((c) => (
                  <div
                    key={c.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)}
                    className={cn("cursor-grab rounded-lg border border-border bg-surface p-2 text-sm shadow-sm active:cursor-grabbing", c.late && "border-red-400")}
                  >
                    <Link href={`/produccion/${c.id}`} className="block font-medium leading-snug hover:text-accent">
                      {c.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      <span className="font-mono">{c.code}</span> · {c.client}
                    </p>
                    <p className="text-xs text-muted">{c.project}</p>
                    <div className="mt-1 flex flex-wrap gap-1 text-[11px]">
                      <span className="rounded bg-surface-2 px-1.5 py-0.5">{c.approvalLabel}</span>
                      <span className="rounded bg-surface-2 px-1.5 py-0.5">{c.billingLabel}</span>
                      {c.due && <span className={cn("rounded px-1.5 py-0.5", c.late ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-surface-2")}>Entrega {c.due}</span>}
                    </div>
                    <select
                      aria-label="Mover a estado"
                      className="mt-2 w-full rounded border border-border bg-surface px-1 py-1 text-xs"
                      value={c.status}
                      onChange={(e) => move(c.id, e.target.value)}
                    >
                      {PRODUCTION_STATUSES.map((o, i) => (
                        <option key={o.key} value={o.key}>
                          {i + 1}. {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
