"use client";
import * as React from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export type ActionState = { ok?: boolean; error?: string; message?: string; fieldErrors?: Record<string, string>; id?: string } | null;
type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const Ctx = React.createContext<ActionState>(null);
export const useFormResult = () => React.useContext(Ctx);

/** Formulario conectado a una server action, con manejo de errores y mensaje de éxito. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  onSuccess,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <Ctx.Provider value={state}>
      <form ref={ref} action={formAction} className={className}>
        {children}
        {state?.error && (
          <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {state.error}
          </p>
        )}
        {state?.ok && state.message && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
            {state.message}
          </p>
        )}
      </form>
    </Ctx.Provider>
  );
}

export function FieldError({ name }: { name: string }) {
  const s = useFormResult();
  const e = s?.fieldErrors?.[name];
  return e ? <p className="mt-1 text-xs text-red-600">{e}</p> : null;
}

export function SubmitButton({
  children,
  variant = "primary",
  className,
  confirm,
  size,
}: {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "danger" | "outline" | "ghost";
  className?: string;
  confirm?: string;
  size?: "sm" | "md" | "icon";
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      disabled={pending}
      className={cn(className)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? "Guardando…" : children}
    </Button>
  );
}

/** Botón que ejecuta una acción con confirmación previa (eliminar, restaurar, anular...) */
export function ConfirmAction({
  action,
  confirm,
  children,
  variant = "danger",
  size = "sm",
  fields,
}: {
  action: Action;
  confirm: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "danger" | "outline" | "ghost";
  size?: "sm" | "md" | "icon";
  fields?: Record<string, string>;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="inline">
      {fields && Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton variant={variant} size={size} confirm={confirm}>
        {children}
      </SubmitButton>
      {state?.error && <span className="ml-2 text-xs text-red-600">{state.error}</span>}
    </form>
  );
}

/** Modal liviano basado en <dialog> nativo */
export function Modal({
  trigger,
  title,
  children,
  wide,
}: {
  trigger: (open: () => void) => React.ReactNode;
  title: string;
  children: (close: () => void) => React.ReactNode;
  wide?: boolean;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [open, setOpen] = React.useState(false);
  const show = () => {
    setOpen(true);
    ref.current?.showModal();
  };
  const close = () => {
    ref.current?.close();
    setOpen(false);
  };
  return (
    <>
      {trigger(show)}
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        className={cn(
          "m-auto w-[calc(100%-1.5rem)] rounded-xl border border-border bg-surface p-0 text-fg shadow-xl backdrop:bg-slate-950/60",
          wide ? "max-w-4xl" : "max-w-lg",
        )}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={close} className="rounded p-1 text-muted hover:bg-surface-2" aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto p-4">{open && children(close)}</div>
      </dialog>
    </>
  );
}
