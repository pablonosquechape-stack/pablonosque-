import { PageHeader } from "@/components/ui";
import { JobForm } from "@/components/forms/job-form";
import { getPickerOptions } from "@/lib/data";
import { todayAR } from "@/lib/utils";
export const metadata = { title: "Nuevo trabajo" };
export default async function Page({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const sp = await searchParams;
  const options = await getPickerOptions();
  return (
    <>
      <PageHeader title="Nuevo trabajo" subtitle="El código único se genera automáticamente al guardar" />
      <JobForm options={options} defaultClientId={sp.cliente} today={todayAR()} />
    </>
  );
}
