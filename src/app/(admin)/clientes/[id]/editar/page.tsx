import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { PageHeader } from "@/components/ui";
import { ClientForm } from "@/components/forms/client-form";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c] = await db.select().from(clients).where(and(eq(clients.id, id), isNull(clients.deletedAt)));
  if (!c) notFound();
  return (
    <>
      <PageHeader title={`Editar: ${c.name}`} />
      <ClientForm client={c} />
    </>
  );
}
