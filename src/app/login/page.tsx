import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/client/forms";
import { Field, Input } from "@/components/ui";
import { ThemeToggle } from "@/components/client/shell";
import { loginAction } from "../actions/auth";

export const metadata = { title: "Ingresar" };

export default async function LoginPage() {
  const u = await getCurrentUser();
  if (u) redirect(u.role === "admin" ? "/" : "/portal");
  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-[#0b1f38] via-[#0f2a4a] to-[#0b1f38] px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-2xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-sky-500 font-bold text-white">AV</span>
            <div className="leading-tight">
              <p className="font-semibold">Audiovisual Manager Pro</p>
              <p className="text-xs text-muted">Producción · Evidencias · Finanzas</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
        <ActionForm action={loginAction} className="space-y-4">
          <Field label="Correo electrónico">
            <Input name="email" type="email" autoComplete="username" required autoFocus />
          </Field>
          <Field label="Contraseña">
            <Input name="password" type="password" autoComplete="current-password" required />
          </Field>
          <SubmitButton className="w-full">Ingresar</SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}
