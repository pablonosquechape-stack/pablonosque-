import { PageHeader } from "@/components/ui";
import { PaymentForm } from "@/components/forms/payment-form";
import { getInvoiceOptions, getPickerOptions } from "@/lib/data";
import { todayAR } from "@/lib/utils";
export const metadata = { title: "Registrar pago" };
export default async function Page({ searchParams }: { searchParams: Promise<{ trabajo?: string; factura?: string; cliente?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Registrar pago recibido" />
      <PaymentForm options={await getPickerOptions()} invoices={await getInvoiceOptions()} defaults={{ jobId: sp.trabajo, invoiceId: sp.factura, clientId: sp.cliente }} today={todayAR()} />
    </>
  );
}
