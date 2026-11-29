"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Clapperboard,
  FolderArchive,
  Wallet,
  CalendarDays,
  BellRing,
  FileBarChart,
  Trash2,
  History,
  UserCog,
  Menu,
  X,
  Moon,
  Sun,
  Search,
  LogOut,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Panel general", icon: LayoutDashboard },
  { href: "/clientes", label: "Clientes y proyectos", icon: Users },
  { href: "/produccion", label: "Producción", icon: Clapperboard },
  { href: "/archivo", label: "Archivo y evidencias", icon: FolderArchive },
  { href: "/finanzas", label: "Finanzas", icon: Wallet },
  { href: "/calendario", label: "Calendario", icon: CalendarDays },
  { href: "/alertas", label: "Alertas", icon: BellRing, badgeKey: "alerts" },
  { href: "/informes", label: "Informes", icon: FileBarChart },
];
const NAV2 = [
  { href: "/usuarios", label: "Usuarios y accesos", icon: UserCog },
  { href: "/actividad", label: "Registro de actividad", icon: History },
  { href: "/papelera", label: "Papelera", icon: Trash2 },
];

export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = React.useState(false);
  React.useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button
      type="button"
      className={cn("rounded-lg p-2 text-muted hover:bg-surface-2", className)}
      aria-label="Cambiar modo claro/oscuro"
      title="Modo claro / oscuro"
      onClick={() => {
        const next = !document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("avm-theme", next ? "dark" : "light");
        } catch {}
        setDark(next);
      }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

export function AdminShell({
  children,
  userName,
  alertCount,
  logout,
}: {
  children: React.ReactNode;
  userName: string;
  alertCount: number;
  logout: () => Promise<void>;
}) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => setOpen(false), [path]);
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  const link = (it: (typeof NAV)[number]) => {
    const Icon = it.icon;
    return (
      <Link
        key={it.href}
        href={it.href}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
          isActive(it.href) ? "bg-white/10 font-medium text-white" : "text-sidebar-fg hover:bg-white/5 hover:text-white",
        )}
      >
        <Icon size={18} className={isActive(it.href) ? "text-sky-400" : ""} />
        <span className="flex-1">{it.label}</span>
        {"badgeKey" in it && alertCount > 0 && (
          <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white">{alertCount}</span>
        )}
      </Link>
    );
  };

  return (
    <div className="min-h-screen lg:flex">
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-500 text-sm font-bold text-white">AV</span>
            <span className="leading-tight">
              <span className="block text-sm font-semibold text-white">Audiovisual</span>
              <span className="block text-[11px] tracking-wider text-sky-300">MANAGER PRO</span>
            </span>
          </Link>
          <button className="text-sidebar-fg lg:hidden" onClick={() => setOpen(false)} aria-label="Cerrar menú">
            <X size={20} />
          </button>
        </div>
        <Link
          href="/archivo/subir"
          className="mx-3 mb-3 flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-3 py-2 text-sm font-medium text-white hover:bg-sky-400"
        >
          <Upload size={16} /> Carga rápida
        </Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {NAV.map(link)}
          <div className="my-3 border-t border-white/10" />
          {NAV2.map(link)}
        </nav>
        <div className="border-t border-white/10 p-3">
          <p className="truncate px-2 text-xs text-sidebar-fg">{userName}</p>
          <form action={logout}>
            <button className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-sidebar-fg hover:bg-white/5 hover:text-white">
              <LogOut size={16} /> Cerrar sesión
            </button>
          </form>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-surface/90 px-4 py-2 backdrop-blur">
          <button className="rounded-lg p-2 text-muted hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menú">
            <Menu size={20} />
          </button>
          <form
            className="relative max-w-xl flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get("q")?.toString().trim();
              if (q) router.push(`/buscar?q=${encodeURIComponent(q)}`);
            }}
          >
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              name="q"
              placeholder="Buscar video, cliente, código, factura, archivo…"
              className="h-9 w-full rounded-lg border border-border bg-surface-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </form>
          <ThemeToggle />
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
