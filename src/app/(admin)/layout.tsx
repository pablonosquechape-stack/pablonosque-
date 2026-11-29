import { requireAdmin } from "@/lib/auth";
import { getAlerts } from "@/lib/data";
import { AdminShell } from "@/components/client/shell";
import { logoutAction } from "../actions/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const alerts = await getAlerts();
  return (
    <AdminShell userName={user.name} alertCount={alerts.filter((a) => a.severity === "alta").length} logout={logoutAction}>
      {children}
    </AdminShell>
  );
}
