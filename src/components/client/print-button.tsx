"use client";
import { Button } from "@/components/ui";
export function PrintButton({ label = "Imprimir / Guardar como PDF" }: { label?: string }) {
  return <Button className="no-print" onClick={() => window.print()}>{label}</Button>;
}
