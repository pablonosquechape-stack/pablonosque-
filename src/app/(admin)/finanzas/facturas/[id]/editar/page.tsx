import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invoiceJobs, invoices } from "@/db/schema";
import { PageHeader } from "@/components/ui";
import { InvoiceForm } from "@/components/forms/invoice-form";
import { getPickerOptions } from "@/lib/data";
import { todayAR } from "@/lib/utils";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, id), isNull(invoices.deletedAt)));
  if (!inv) notFound();
  const links = await db.select().from(invoiceJobs).where(eq(invoiceJobs.invoiceId, id));
  return (
    <>
      <PageHeader title={`Editar factura ${inv.number}`} />
      <InvoiceForm options={await getPickerOptions()} invoice={inv} linkedJobIds={links.map((l) => l.jobId)} linkedAmounts={Object.fromEntries(links.map((l) => [l.jobId, l.amount]))} today={todayAR()} />
    </>
  );
}
