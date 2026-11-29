import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { jobs } from "@/db/schema";
import { PageHeader } from "@/components/ui";
import { JobForm } from "@/components/forms/job-form";
import { getPickerOptions } from "@/lib/data";
import { todayAR } from "@/lib/utils";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [j] = await db.select().from(jobs).where(and(eq(jobs.id, id), isNull(jobs.deletedAt)));
  if (!j) notFound();
  return (
    <>
      <PageHeader title={`Editar ${j.code}`} subtitle={j.title} />
      <JobForm job={j} options={await getPickerOptions()} today={todayAR()} />
    </>
  );
}
