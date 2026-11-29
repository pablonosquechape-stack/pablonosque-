import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { LogOut } from "lucide-react";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ThemeToggle } from "@/components/client/shell";
import { logoutAction } from "../actions/auth";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  if (u.role !== "client") redirect("/");
  const [c] = await db.select().from(clients).where(eq(clients.id, u.clientId!));
  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-20 border-b border-border bg-[#0b1f38] text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-500 text-sm font-bold">AV</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">{c?.name}</p>
            <p className="hidden text-[11px] text-sky-300 sm:block">Portal de seguimiento · solo consulta</p>
          </div>
          <nav className="flex gap-1 text-sm">
            <Link href="/portal" className="rounded px-2 py-1 hover:bg-white/10">Trabajos</Link>
            <Link href="/portal/informe" className="rounded px-2 py-1 hover:bg-white/10">Informe</Link>
          </nav>
          <ThemeToggle className="text-slate-300 hover:bg-white/10" />
          <form action={logoutAction}>
            <button className="rounded p-2 text-slate-300 hover:bg-white/10" title="Cerrar sesión" aria-label="Cerrar sesión"><LogOut size={18} /></button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
