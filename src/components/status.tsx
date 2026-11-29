import { Badge, type Tone } from "@/components/ui";
import {
  APPROVAL_STATUSES,
  INVOICE_STATUSES,
  JOB_BILLING_STATUSES,
  PRODUCTION_STATUSES,
  labelOf,
} from "@/lib/constants";

const prodTone: Record<string, Tone> = {
  solicitado: "gray",
  esperando_guion: "amber",
  guion_recibido: "blue",
  guion_enviado: "blue",
  esperando_aprobacion: "amber",
  aprobado_edicion: "navy",
  en_edicion: "violet",
  primera_version: "blue",
  esperando_correcciones: "amber",
  en_correccion: "violet",
  aprobado_definitivo: "green",
  entregado: "green",
  cerrado: "gray",
};
const apprTone: Record<string, Tone> = {
  sin_enviar: "gray",
  pendiente: "amber",
  guion_aprobado: "blue",
  correcciones_solicitadas: "red",
  aprobado: "green",
  rechazado: "red",
};
const billTone: Record<string, Tone> = {
  sin_cargo: "gray",
  no_facturado: "gray",
  facturado: "blue",
  pendiente: "amber",
  parcial: "violet",
  pagado: "green",
  vencido: "red",
  anulado: "gray",
};

export const ProductionBadge = ({ s }: { s: string }) => <Badge tone={prodTone[s] ?? "gray"}>{labelOf(PRODUCTION_STATUSES, s)}</Badge>;
export const ApprovalBadge = ({ s }: { s: string }) => <Badge tone={apprTone[s] ?? "gray"}>{labelOf(APPROVAL_STATUSES, s)}</Badge>;
export const BillingBadge = ({ s }: { s: string }) => <Badge tone={billTone[s] ?? "gray"}>{labelOf(JOB_BILLING_STATUSES, s)}</Badge>;
export const InvoiceBadge = ({ s }: { s: string }) => <Badge tone={billTone[s] ?? "gray"}>{labelOf(INVOICE_STATUSES, s)}</Badge>;
