"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, invoiceJobs, invoices, jobEvents, jobs, payments } from "@/db/schema";
import { assertAdmin } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { PAYMENT_METHODS, keysOf } from "@/lib/constants";
import { amount, currency, errorMessage, formObject, optDate, optText, optUuid, reqDate, reqText, zodError } from "@/lib/validation";
import { computeFinance } from "@/lib/finance";
import { money, parseLocalDateTimeAR, todayAR } from "@/lib/utils";
import type { ActionState } from "@/components/client/forms";

const invoiceSchema = z.object({
  id: optUuid,
  number: reqText("El número de factura es obligatorio"),
  issueDate: reqDate("Fecha de emisión inválida"),
  dueDate: optDate,
  clientId: z.string().uuid("Elegí el cliente"),
  amount: amount("Importe inválido"),
  currency,
  issuerName: optText,
  issuerCuit: optText,
  notes: optText,
  jobIds: z.array(z.string().uuid()),
  existingFileId: optUuid,
});

export async function saveInvoice(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const p = invoiceSchema.safeParse(formObject(fd, ["jobIds"]));
    if (!p.success) return zodError(p.error);
    const { id, jobIds, existingFileId, ...data } = p.data;
    if (Number(data.amount) <= 0) return { error: "El importe debe ser mayor a cero", fieldErrors: { amount: "Mayor a cero" } };
    if (data.dueDate && data.dueDate < data.issueDate) return { error: "El vencimiento no puede ser anterior a la emisión", fieldErrors: { dueDate: "Anterior a la emisión" } };

    const dup = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(and(eq(invoices.clientId, data.clientId), eq(invoices.number, data.number), isNull(invoices.deletedAt), id ? ne(invoices.id, id) : undefined));
    if (dup.length) return { error: `Ya existe la factura ${data.number} para este cliente`, fieldErrors: { number: "Número repetido" } };

    const js = jobIds.length ? await db.select().from(jobs).where(inArray(jobs.id, jobIds)) : [];
    if (js.some((j) => j.clientId !== data.clientId)) return { error: "Todos los trabajos deben pertenecer al cliente de la factura" };
    if (js.some((j) => j.currency !== data.currency)) return { error: "Los trabajos asociados deben estar en la misma moneda que la factura" };

    // Porción de la factura para cada trabajo (campo opcional jobAmount_<id>)
    const portions = new Map<string, string | null>();
    for (const jid of jobIds) {
      const raw = fd.get(`jobAmount_${jid}`)?.toString().trim();
      if (!raw) portions.set(jid, null);
      else {
        const a = amount().safeParse(raw);
        if (!a.success) return { error: "Importe por trabajo inválido" };
        portions.set(jid, a.data);
      }
    }
    const sumPortions = [...portions.values()].filter(Boolean).reduce((s, v) => s + Number(v), 0);
    if (sumPortions > Number(data.amount) + 0.01) return { error: "La suma de importes por trabajo supera el total de la factura" };

    let invoiceId = id;
    await db.transaction(async (tx) => {
      let previousJobIds: string[] = [];
      if (id) {
        const [before] = await tx.select().from(invoices).where(eq(invoices.id, id));
        if (!before) throw new Error("La factura no existe");
        previousJobIds = (await tx.select().from(invoiceJobs).where(eq(invoiceJobs.invoiceId, id))).map((l) => l.jobId);
        await tx.update(invoices).set({ ...data, updatedAt: new Date() }).where(eq(invoices.id, id));
        await tx.delete(invoiceJobs).where(eq(invoiceJobs.invoiceId, id));
        await logActivity(u, "editar", "factura", id, `Editó la factura ${data.number}`, { antes: before, despues: data });
      } else {
        const [inv] = await tx.insert(invoices).values({ ...data, createdBy: u.id }).returning({ id: invoices.id });
        invoiceId = inv.id;
        await logActivity(u, "crear", "factura", inv.id, `Registró la factura ${data.number} por ${money(data.amount, data.currency)}`);
      }
      if (jobIds.length) await tx.insert(invoiceJobs).values(jobIds.map((jid) => ({ invoiceId: invoiceId!, jobId: jid, amount: portions.get(jid) ?? null })));
      for (const j of js.filter((x) => !previousJobIds.includes(x.id))) {
        await tx.insert(jobEvents).values({
          jobId: j.id,
          type: "factura_emitida",
          occurredAt: parseLocalDateTimeAR(data.issueDate),
          description: `Factura ${data.number} emitida por ${money(data.amount, data.currency)}`,
          data: { invoiceId },
          createdBy: u.id,
        });
      }
      for (const jid of previousJobIds.filter((x) => !jobIds.includes(x))) {
        await tx.insert(jobEvents).values({ jobId: jid, type: "nota",
        visibleToClient: false, occurredAt: new Date(), description: `Se desvinculó la factura ${data.number} de este trabajo`, createdBy: u.id });
      }
      if (existingFileId) await tx.update(files).set({ invoiceId, clientId: data.clientId, category: "factura_emitida", updatedAt: new Date() }).where(eq(files.id, existingFileId));
    });
    revalidatePath("/finanzas");
    return { ok: true, id: invoiceId!, message: "Factura guardada" };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function cancelInvoice(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const reason = fd.get("reason")?.toString().trim() || null;
    const undo = fd.get("undo") === "1";
    const [inv] = await db.update(invoices).set({ cancelled: !undo, cancelledReason: undo ? null : reason, updatedAt: new Date() }).where(eq(invoices.id, id)).returning();
    const links = await db.select().from(invoiceJobs).where(eq(invoiceJobs.invoiceId, id));
    for (const l of links)
      await db.insert(jobEvents).values({ jobId: l.jobId, type: "nota",
        visibleToClient: false, occurredAt: new Date(), description: undo ? `Se revirtió la anulación de la factura ${inv.number}` : `Factura ${inv.number} anulada${reason ? `: ${reason}` : ""}`, createdBy: u.id });
    await logActivity(u, undo ? "restaurar" : "anular", "factura", id, `${undo ? "Revirtió la anulación de" : "Anuló"} la factura ${inv.number}`, { reason });
    revalidatePath(`/finanzas/facturas/${id}`);
    return { ok: true, message: undo ? "Anulación revertida" : "Factura anulada" };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function deleteInvoice(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const ps = await db.select({ id: payments.id }).from(payments).where(and(eq(payments.invoiceId, id), isNull(payments.deletedAt)));
    if (ps.length) return { error: "La factura tiene pagos registrados. Anulala o enviá primero esos pagos a la papelera." };
    const [inv] = await db.update(invoices).set({ deletedAt: new Date() }).where(eq(invoices.id, id)).returning();
    await logActivity(u, "eliminar", "factura", id, `Envió a la papelera la factura ${inv?.number}`);
    revalidatePath("/finanzas");
    return { ok: true, message: "Factura enviada a la papelera" };
  } catch (e) {
    return errorMessage(e);
  }
}

const paymentSchema = z.object({
  id: optUuid,
  clientId: z.string().uuid("Elegí el cliente"),
  invoiceId: optUuid,
  jobId: optUuid,
  paidAt: reqDate("Fecha de pago inválida"),
  amount: amount("Importe inválido"),
  currency,
  method: z.enum(keysOf(PAYMENT_METHODS)),
  reference: optText,
  notes: optText,
  confirmed: z.literal("on", { message: "Confirmá que el pago fue efectivamente recibido" }),
});

export async function savePayment(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const p = paymentSchema.safeParse(formObject(fd));
    if (!p.success) return zodError(p.error);
    const { id, confirmed: _c, ...data } = p.data;
    void _c;
    if (Number(data.amount) <= 0) return { error: "El importe debe ser mayor a cero" };
    if (data.paidAt > todayAR()) return { error: "La fecha de pago no puede ser futura", fieldErrors: { paidAt: "Fecha futura" } };

    let relatedJobs: string[] = [];
    if (data.invoiceId) {
      const [inv] = await db.select().from(invoices).where(eq(invoices.id, data.invoiceId));
      if (!inv || inv.clientId !== data.clientId) return { error: "La factura no pertenece al cliente" };
      if (inv.cancelled) return { error: "No se pueden registrar pagos sobre una factura anulada" };
      if (inv.currency !== data.currency) return { error: `La factura está en ${inv.currency}; registrá el pago en la misma moneda` };
      const links = await db.select().from(invoiceJobs).where(eq(invoiceJobs.invoiceId, inv.id));
      relatedJobs = links.map((l) => l.jobId);
      if (data.jobId && relatedJobs.length && !relatedJobs.includes(data.jobId)) return { error: "El trabajo elegido no está incluido en esa factura" };
      // Control de sobrepago
      const pays = await db.select().from(payments).where(and(eq(payments.invoiceId, inv.id), isNull(payments.deletedAt)));
      const { invoiceCalc } = computeFinance([], [inv], [], pays.filter((x) => x.id !== id), todayAR());
      const bal = invoiceCalc.get(inv.id)!.balance;
      if (Number(data.amount) > bal + 0.01) return { error: `El pago supera el saldo de la factura (${money(bal, inv.currency)})` };
    }
    if (data.jobId) {
      const [j] = await db.select().from(jobs).where(eq(jobs.id, data.jobId));
      if (!j || j.clientId !== data.clientId) return { error: "El trabajo no pertenece al cliente" };
      if (j.currency !== data.currency) return { error: `El trabajo está en ${j.currency}; registrá el pago en la misma moneda` };
      relatedJobs = [data.jobId];
    }

    let paymentId = id;
    await db.transaction(async (tx) => {
      if (id) {
        const [before] = await tx.select().from(payments).where(eq(payments.id, id));
        await tx.update(payments).set({ ...data, updatedAt: new Date() }).where(eq(payments.id, id));
        await logActivity(u, "editar", "pago", id, `Editó un pago de ${money(data.amount, data.currency)}`, { antes: before, despues: data });
        for (const jid of relatedJobs)
          await tx.insert(jobEvents).values({ jobId: jid, type: "nota",
        visibleToClient: false, occurredAt: new Date(), description: `Se corrigió el pago del ${before?.paidAt}: ${money(before?.amount ?? 0, before?.currency)} → ${money(data.amount, data.currency)}`, createdBy: u.id });
      } else {
        const [pay] = await tx.insert(payments).values({ ...data, createdBy: u.id }).returning({ id: payments.id });
        paymentId = pay.id;
        await logActivity(u, "crear", "pago", pay.id, `Registró un pago de ${money(data.amount, data.currency)}`, data);
        for (const jid of relatedJobs)
          await tx.insert(jobEvents).values({
            jobId: jid,
            type: "pago_registrado",
            occurredAt: parseLocalDateTimeAR(data.paidAt),
            description: `Pago recibido: ${money(data.amount, data.currency)}${data.invoiceId && !data.jobId ? " (aplicado a la factura)" : ""}`,
            notes: data.reference ? `Referencia: ${data.reference}` : null,
            data: { paymentId: pay.id, invoiceId: data.invoiceId },
            createdBy: u.id,
          });
      }
    });
    revalidatePath("/finanzas");
    return { ok: true, id: paymentId!, message: "Pago registrado" };
  } catch (e) {
    return errorMessage(e);
  }
}

export async function deletePayment(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const [p] = await db.update(payments).set({ deletedAt: new Date() }).where(eq(payments.id, id)).returning();
    if (p?.jobId)
      await db.insert(jobEvents).values({ jobId: p.jobId, type: "nota",
        visibleToClient: false, occurredAt: new Date(), description: `Se envió a la papelera el pago del ${p.paidAt} por ${money(p.amount, p.currency)}`, createdBy: u.id });
    await logActivity(u, "eliminar", "pago", id, `Envió a la papelera un pago de ${money(p?.amount ?? 0, p?.currency)}`);
    revalidatePath("/finanzas");
    return { ok: true, message: "Pago enviado a la papelera" };
  } catch (e) {
    return errorMessage(e);
  }
}

/** Extrae la capa de texto de un PDF (facturas electrónicas). No usa OCR: si no hay texto, lo informa. */
export async function extractPdfText(fd: FormData): Promise<{ text?: string; error?: string }> {
  try {
    await assertAdmin();
    const f = fd.get("file");
    if (!(f instanceof File)) return { error: "Archivo inválido" };
    if (f.size > 4.5 * 1024 * 1024) return { error: "PDF demasiado grande para leer automáticamente (máx. 4,5 MB). Cargá los datos a mano." };
    const buf = new Uint8Array(await f.arrayBuffer());
    if (Buffer.from(buf.subarray(0, 5)).toString("latin1") !== "%PDF-") return { error: "El archivo no es un PDF válido" };
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(buf);
    const { text } = await extractText(pdf, { mergePages: true });
    const t = Array.isArray(text) ? text.join("\n") : text;
    if (!t.trim()) return { error: "El PDF no tiene texto (es una imagen escaneada). Subilo como imagen JPG/PNG para usar OCR, o cargá los datos a mano." };
    return { text: t };
  } catch (e) {
    console.error(e);
    return { error: "No se pudo leer el PDF. Cargá los datos a mano." };
  }
}

/** Asocia un comprobante ya subido a un pago (no modifica el estado del pago) */
export async function linkFileToPayment(fileId: string, paymentId: string) {
  const u = await assertAdmin();
  await db.update(files).set({ paymentId, category: "comprobante_pago", updatedAt: new Date() }).where(eq(files.id, z.string().uuid().parse(fileId)));
  await logActivity(u, "editar", "archivo", fileId, "Asoció un comprobante a un pago");
}
