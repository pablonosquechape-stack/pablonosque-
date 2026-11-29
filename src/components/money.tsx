import { money } from "@/lib/utils";

/** Muestra importes por moneda (no se convierten entre sí) */
export function MoneyTotals({ t, className }: { t: Record<string, number>; className?: string }) {
  const entries = Object.entries(t).filter(([, v]) => Math.abs(v) > 0.004);
  if (!entries.length) return <span className={className}>{money(0, "ARS")}</span>;
  return (
    <span className={className}>
      {entries
        .sort(([a], [b]) => (a === "ARS" ? -1 : b === "ARS" ? 1 : 0))
        .map(([c, v]) => (
          <span key={c} className="block">
            {money(v, c)}
          </span>
        ))}
    </span>
  );
}
