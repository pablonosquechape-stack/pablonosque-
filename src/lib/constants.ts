// Catálogos del sistema. Las claves se guardan en la base; las etiquetas se muestran en la interfaz.

export const PRODUCTION_STATUSES = [
  { key: "solicitado", label: "Solicitado" },
  { key: "esperando_guion", label: "Esperando guion" },
  { key: "guion_recibido", label: "Guion recibido" },
  { key: "guion_enviado", label: "Guion enviado para aprobación" },
  { key: "esperando_aprobacion", label: "Esperando aprobación" },
  { key: "aprobado_edicion", label: "Aprobado para edición" },
  { key: "en_edicion", label: "En edición" },
  { key: "primera_version", label: "Primera versión entregada" },
  { key: "esperando_correcciones", label: "Esperando correcciones" },
  { key: "en_correccion", label: "En corrección" },
  { key: "aprobado_definitivo", label: "Aprobado definitivamente" },
  { key: "entregado", label: "Entregado" },
  { key: "cerrado", label: "Cerrado" },
] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number]["key"];

export const APPROVAL_STATUSES = [
  { key: "sin_enviar", label: "Sin enviar a aprobación" },
  { key: "pendiente", label: "Pendiente de aprobación" },
  { key: "guion_aprobado", label: "Guion aprobado" },
  { key: "correcciones_solicitadas", label: "Correcciones solicitadas" },
  { key: "aprobado", label: "Aprobado" },
  { key: "rechazado", label: "Rechazado" },
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number]["key"];

// Estado de cobro de un trabajo: se calcula a partir de facturas y pagos confirmados.
export const JOB_BILLING_STATUSES = [
  { key: "sin_cargo", label: "Sin cargo" },
  { key: "no_facturado", label: "No facturado" },
  { key: "facturado", label: "Facturado" },
  { key: "pendiente", label: "Pendiente de pago" },
  { key: "parcial", label: "Pago parcial" },
  { key: "pagado", label: "Pagado" },
  { key: "vencido", label: "Vencido" },
] as const;
export type JobBillingStatus = (typeof JOB_BILLING_STATUSES)[number]["key"];

// Estado de una factura: se calcula (salvo "anulado", que es una decisión manual).
export const INVOICE_STATUSES = [
  { key: "facturado", label: "Facturado" },
  { key: "pendiente", label: "Pendiente de pago" },
  { key: "parcial", label: "Pago parcial" },
  { key: "pagado", label: "Pagado" },
  { key: "vencido", label: "Vencido" },
  { key: "anulado", label: "Anulado" },
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]["key"];

export const CONTENT_TYPES = [
  { key: "reel", label: "Reel" },
  { key: "short", label: "Short" },
  { key: "video_largo", label: "Video largo" },
  { key: "publicacion", label: "Publicación" },
  { key: "otro", label: "Otro" },
] as const;

export const CURRENCIES = [
  { key: "ARS", label: "ARS — Pesos argentinos" },
  { key: "USD", label: "USD — Dólares" },
] as const;
export type Currency = "ARS" | "USD";

export const PAYMENT_METHODS = [
  { key: "transferencia", label: "Transferencia bancaria" },
  { key: "mercadopago", label: "Mercado Pago" },
  { key: "efectivo", label: "Efectivo" },
  { key: "deposito", label: "Depósito" },
  { key: "paypal", label: "PayPal" },
  { key: "cripto", label: "Cripto / USDT" },
  { key: "otro", label: "Otro" },
] as const;

export const FILE_CATEGORIES = [
  { key: "factura_emitida", label: "Factura emitida" },
  { key: "factura_recibida", label: "Factura recibida" },
  { key: "comprobante_pago", label: "Comprobante de pago" },
  { key: "captura_conversacion", label: "Captura de conversación" },
  { key: "guion", label: "Guion" },
  { key: "primera_version", label: "Primera versión del video" },
  { key: "video_final", label: "Video final" },
  { key: "material_original", label: "Material original" },
  { key: "correcciones", label: "Correcciones" },
  { key: "aprobacion_cliente", label: "Aprobación del cliente" },
  { key: "otros", label: "Otros documentos" },
] as const;
export type FileCategory = (typeof FILE_CATEGORIES)[number]["key"];

export const EVENT_TYPES = [
  { key: "solicitud", label: "Solicitud del trabajo" },
  { key: "guion_recibido", label: "Recepción del guion" },
  { key: "guion_enviado", label: "Envío del guion" },
  { key: "guion_aprobado", label: "Aprobación del guion" },
  { key: "inicio_edicion", label: "Inicio de edición" },
  { key: "primera_entrega", label: "Primera entrega" },
  { key: "correcciones", label: "Correcciones solicitadas" },
  { key: "aprobacion_definitiva", label: "Aprobación definitiva" },
  { key: "entrega_final", label: "Entrega final" },
  { key: "publicacion", label: "Publicación" },
  { key: "factura_emitida", label: "Emisión de factura" },
  { key: "pago_registrado", label: "Registro de pago" },
  { key: "cambio_estado", label: "Cambio de estado de producción" },
  { key: "cambio_aprobacion", label: "Cambio de estado de aprobación" },
  { key: "archivo_adjunto", label: "Archivo adjunto" },
  { key: "comentario_cliente", label: "Comentario del cliente" },
  { key: "aprobacion_cliente", label: "Aprobación del cliente (portal)" },
  { key: "nota", label: "Nota / observación" },
] as const;
export type EventType = (typeof EVENT_TYPES)[number]["key"];

// Fechas de la ficha que generan automáticamente un hito en el historial.
export const JOB_DATE_FIELDS = [
  { field: "requestedAt", label: "Fecha de solicitud", event: "solicitud" },
  { field: "scriptReceivedAt", label: "Recepción del guion", event: "guion_recibido" },
  { field: "scriptSentAt", label: "Envío del guion", event: "guion_enviado" },
  { field: "scriptApprovedAt", label: "Aprobación del guion", event: "guion_aprobado" },
  { field: "editStartedAt", label: "Inicio de edición", event: "inicio_edicion" },
  { field: "firstDeliveryAt", label: "Primera entrega", event: "primera_entrega" },
  { field: "correctionsRequestedAt", label: "Solicitud de correcciones", event: "correcciones" },
  { field: "finalApprovalAt", label: "Aprobación definitiva", event: "aprobacion_definitiva" },
  { field: "finalDeliveryAt", label: "Entrega final", event: "entrega_final" },
  { field: "publishedAt", label: "Publicación", event: "publicacion" },
] as const;
export type JobDateField = (typeof JOB_DATE_FIELDS)[number]["field"];

export const TIMEZONE = "America/Argentina/Buenos_Aires";

// Umbrales de alertas (días)
export const ALERTS = {
  scriptApprovalDays: 3, // guion esperando aprobación más de N días
  correctionsDays: 2, // correcciones pendientes más de N días
  dueSoonDays: 5, // facturas que vencen en los próximos N días
};

export function labelOf<T extends { key: string; label: string }>(list: readonly T[], key: string | null | undefined) {
  if (!key) return "—";
  return list.find((x) => x.key === key)?.label ?? key;
}

export const keysOf = <T extends { key: string }>(list: readonly T[]) =>
  list.map((x) => x.key) as [T["key"], ...T["key"][]];
