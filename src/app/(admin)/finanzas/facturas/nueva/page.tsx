import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { files } from "@/db/schema";
import { PageHeader } from "@/components/ui";
import { InvoiceForm } from "@/components/forms/invoice-form";
import { getPickerOptions } from "@/lib/data";
import { todayAR } from "@/lib/utils";
export const metadata = { title: "Nueva factura" };
export default async function Page({ searchParams }: { searchParams: Promise<{ trabajo?: string; archivo?: string }> }) {
  const sp = await searchParams;
  let existing: { id: string; name: string; mime: string } | undefined;
  if (sp.archivo && /^[0-9a-f-]{36}$/i.test(sp.archivo)) {
    const [f] = await db.select().from(files).where(and(eq(files.id, sp.archivo), isNull(files.deletedAt)));
    if (f) existing = { id: f.id, name: f.originalName, mime: f.mimeType };
  }
  return (
    <>
      <PageHeader title="Registrar factura" subtitle="Podés pegar o subir la factura para leer sus datos automáticamente (OCR)" />
      <InvoiceForm options={await getPickerOptions()} defaultJobId={sp.trabajo} existingFile={existing} today={todayAR()} />
    </>
  );
}
