import { PageHeader } from "@/components/ui";
import { ClientForm } from "@/components/forms/client-form";
export const metadata = { title: "Nuevo cliente" };
export default function Page() {
  return (
    <>
      <PageHeader title="Nuevo cliente" />
      <ClientForm />
    </>
  );
}
