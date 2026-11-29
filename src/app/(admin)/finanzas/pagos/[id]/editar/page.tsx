import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { PageHeader } from "@/components/ui";
import { PaymentForm } from "@/components/forms/payment-form";
import { getInvoiceOptions, getPickerOptions } from "@/lib/data";
import { todayAR } from "@/lib/utils";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p] = await db.select().from(payments).where(and(eq(payments.id, id), isNull(payments.deletedAt)));
  if (!p) notFound();
  return (
    <>
      <PageHeader title="Editar pago" />
      <PaymentForm options={await getPickerOptions()} invoices={await getInvoiceOptions()} payment={p} today={todayAR()} />
    </>
  );
}
