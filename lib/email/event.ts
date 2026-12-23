/**
 * Emails transaccionales para Eventos: confirmación de entrada y de cupos
 * adicionales (re-compra).
 */

import type { SendEmailDto } from "@/lib/dto/email-dto";
import { emailBaseLayout, emailCtaStyle } from "./base-layout";
import { escapeHtml } from "./utils";
import { formatLongDateTime } from "./format-datetime";
import type { EmailBranding } from "./branding";
import { formatPriceOrFree } from "@/lib/domain/money";
import { entryLinksHtml, entryLinksText, type EntryLink } from "./event-online";

const DEFAULT_FROM = process.env.EMAIL_FROM ?? "onboarding@resend.dev";

function fromForBranding(b: EmailBranding): string {
  return process.env.EMAIL_FROM ?? `${b.centerName} <onboarding@resend.dev>`;
}

export type EventTicketConfirmationKind = "purchase" | "addition";

export interface EventTicketConfirmationEmailData {
  toEmail: string;
  userName?: string;
  eventTitle: string;
  startsAt: Date;
  endsAt: Date;
  location: string | null;
  amountCents: number;
  currency: string;
  /** Total de cupos del usuario luego de esta operación. Default 1. */
  quantity?: number;
  /** "purchase" = compra inicial; "addition" = re-compra de cupos extra. */
  kind?: EventTicketConfirmationKind;
  /** Cupos agregados en esta operación (solo relevante con kind="addition"). */
  addedQuantity?: number;
  eventUrl?: string;
  preferencesUrl?: string;
  /** Evento online: links personales de cada cupo. */
  entryLinks?: EntryLink[];
  /** Compra guest sin reclamar: link para crear la contraseña (vence a las 72 h). */
  claimUrl?: string;
  branding: EmailBranding;
}

export function buildEventTicketConfirmationEmail(
  data: EventTicketConfirmationEmailData
): SendEmailDto {
  const { branding } = data;
  const greeting = data.userName ? `Hola ${escapeHtml(data.userName)}` : "Hola";
  const when = formatLongDateTime(data.startsAt, branding.timezone);
  const cta = emailCtaStyle(branding.colorSecondary);
  const quantity = data.quantity && data.quantity > 0 ? data.quantity : 1;
  const kind: EventTicketConfirmationKind = data.kind ?? "purchase";
  const addedQuantity = data.addedQuantity && data.addedQuantity > 0 ? data.addedQuantity : null;

  const locationLine = data.location
    ? `<p style="margin:4px 0 0;font-size:14px;color:#5C5A56;">${escapeHtml(data.location)}</p>`
    : "";

  let intro: string;
  let detailLine: string;
  let textIntro: string;
  let subject: string;

  if (kind === "addition" && addedQuantity != null) {
    intro = `<p>Agregaste <strong>${addedQuantity}</strong> ${addedQuantity === 1 ? "cupo" : "cupos"} a tu reserva de <strong>${escapeHtml(data.eventTitle)}</strong>. ¡Los esperamos!</p>`;
    detailLine = `<p style="margin:6px 0 0;font-size:14px;color:#5C5A56;">Ahora tienes <strong style="color:#2A2A2A;">${quantity}</strong> ${quantity === 1 ? "entrada" : "entradas"} en total.</p>`;
    textIntro = `Agregaste ${addedQuantity} ${addedQuantity === 1 ? "cupo" : "cupos"} a tu reserva de ${data.eventTitle}. Ahora tienes ${quantity} ${quantity === 1 ? "entrada" : "entradas"} en total.`;
    subject = `Cupos adicionales confirmados: ${data.eventTitle}`;
  } else {
    intro =
      quantity > 1
        ? `<p>Tu reserva de <strong>${quantity} cupos</strong> para <strong>${escapeHtml(data.eventTitle)}</strong> está confirmada. ¡Los esperamos!</p>`
        : `<p>Tu entrada para <strong>${escapeHtml(data.eventTitle)}</strong> está confirmada. ¡Te esperamos!</p>`;
    detailLine =
      quantity > 1
        ? `<p style="margin:6px 0 0;font-size:14px;color:#5C5A56;">Compraste <strong style="color:#2A2A2A;">${quantity}</strong> cupos.</p>`
        : "";
    textIntro =
      quantity > 1
        ? `Tu reserva de ${quantity} cupos para ${data.eventTitle} está confirmada.`
        : `Tu entrada para ${data.eventTitle} está confirmada.`;
    subject = `Confirmación: ${data.eventTitle}`;
  }

  const ctaLine = data.eventUrl
    ? `<p style="text-align:center;margin:24px 0;"><a href="${data.eventUrl}" style="${cta}">Ver detalles del evento</a></p>`
    : "";

  const claimLine = data.claimUrl
    ? `<p style="margin:16px 0 0;">Activa tu cuenta para ver tus entradas cuando quieras (el enlace vence en 72 horas):</p>
    <p style="text-align:center;margin:12px 0;"><a href="${data.claimUrl}" style="${cta}">Activar mi cuenta</a></p>`
    : "";

  const body = `
    <p>${greeting},</p>
    ${intro}
    <table role="presentation" width="100%" style="margin:16px 0;background:#F5F0E9;border-radius:10px;padding:16px;">
      <tr><td>
        <p style="margin:0;font-size:16px;font-weight:600;color:${branding.colorPrimary};">${escapeHtml(data.eventTitle)}</p>
        <p style="margin:6px 0 0;font-size:14px;color:#5C5A56;">${escapeHtml(when)}</p>
        ${locationLine}
        ${detailLine}
        <p style="margin:8px 0 0;font-size:13px;color:#8A8782;">Pagaste <strong style="color:#2A2A2A;">${escapeHtml(formatPriceOrFree(data.amountCents, data.currency))}</strong></p>
      </td></tr>
    </table>
    ${data.entryLinks?.length ? entryLinksHtml(data.entryLinks, branding.colorPrimary) : ""}
    ${ctaLine}
    ${claimLine}`;

  const html = emailBaseLayout({ body, branding, preferencesUrl: data.preferencesUrl });

  const textLines = [
    `${greeting},`,
    textIntro,
    `Fecha: ${when}`,
    data.location ? `Lugar: ${data.location}` : "",
    `Valor pagado: ${formatPriceOrFree(data.amountCents, data.currency)}`,
    data.entryLinks?.length ? `Tus entradas:\n${entryLinksText(data.entryLinks)}` : "",
    data.eventUrl ? `Ver detalles: ${data.eventUrl}` : "",
    data.claimUrl ? `Activa tu cuenta (vence en 72 horas): ${data.claimUrl}` : "",
    `— ${branding.centerName}`,
  ].filter(Boolean).join("\n");

  return {
    from: fromForBranding(branding),
    to: [data.toEmail],
    subject,
    html,
    text: textLines,
  };
}

export interface EventRegistrationNoticeEmailData {
  /** Email de contacto del centro (admin). */
  toEmail: string;
  eventTitle: string;
  startsAt: Date;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string | null;
  /** Cupos de esta operación (compra inicial o agregados). */
  quantity: number;
  kind: EventTicketConfirmationKind;
  amountCents: number;
  currency: string;
  /** Cupos confirmados del evento después de esta inscripción. */
  paidSeats: number;
  maxCapacity: number | null;
  adminEventUrl: string;
  branding: EmailBranding;
}

/** Aviso al admin del centro: alguien se inscribió (o sumó cupos) a un evento. */
export function buildEventRegistrationNoticeToAdminEmail(data: EventRegistrationNoticeEmailData): SendEmailDto {
  const { branding } = data;
  const when = formatLongDateTime(data.startsAt, branding.timezone);
  const cta = emailCtaStyle(branding.colorSecondary);
  const seats = `${data.quantity} ${data.quantity === 1 ? "cupo" : "cupos"}`;
  const isAddition = data.kind === "addition";
  const headline = isAddition
    ? `${data.buyerName} sumó ${seats} a su inscripción.`
    : `${data.buyerName} se inscribió (${seats}).`;
  const occupancy =
    data.maxCapacity != null
      ? `${data.paidSeats} de ${data.maxCapacity} cupos confirmados`
      : `${data.paidSeats} ${data.paidSeats === 1 ? "cupo confirmado" : "cupos confirmados"}`;
  const price = formatPriceOrFree(data.amountCents, data.currency);
  const contact = [data.buyerEmail, data.buyerPhone].filter(Boolean).join(" · ");

  const body = `
    <p><strong>${escapeHtml(headline)}</strong></p>
    <table role="presentation" width="100%" style="margin:16px 0;background:#F5F0E9;border-radius:10px;padding:16px;">
      <tr><td>
        <p style="margin:0;font-size:16px;font-weight:600;color:${branding.colorPrimary};">${escapeHtml(data.eventTitle)}</p>
        <p style="margin:6px 0 0;font-size:14px;color:#5C5A56;">${escapeHtml(when)}</p>
        <p style="margin:10px 0 0;font-size:14px;color:#2A2A2A;">${escapeHtml(data.buyerName)}</p>
        <p style="margin:2px 0 0;font-size:13px;color:#5C5A56;">${escapeHtml(contact)}</p>
        <p style="margin:10px 0 0;font-size:13px;color:#5C5A56;">Valor: <strong style="color:#2A2A2A;">${escapeHtml(price)}</strong> · ${escapeHtml(occupancy)}</p>
      </td></tr>
    </table>
    <p style="text-align:center;margin:24px 0;"><a href="${data.adminEventUrl}" style="${cta}">Ver inscritos</a></p>`;

  const text = [
    headline,
    `${data.eventTitle} — ${when}`,
    `${data.buyerName} (${contact})`,
    `Valor: ${price} · ${occupancy}`,
    `Ver inscritos: ${data.adminEventUrl}`,
    `— ${branding.centerName}`,
  ].join("\n");

  return {
    from: fromForBranding(branding),
    to: [data.toEmail],
    subject: `${isAddition ? "Cupos adicionales" : "Nueva inscripción"}: ${data.eventTitle} — ${data.buyerName}`,
    html: emailBaseLayout({ body, branding }),
    text,
  };
}

export { DEFAULT_FROM };
