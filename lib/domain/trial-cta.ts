import { formatMoney } from "./money";

/** Qué ofrecerle a alguien que viene por primera vez (o que ya compró su prueba). */
export type TrialCta =
  | { kind: "free" }
  | { kind: "buy"; planId: string; amountCents: number; currency: string }
  | { kind: "book" };

/** Textos del CTA de clase de prueba. En modo pagado nunca dice "gratis" ni "sin costo". */
export function trialCtaCopy(cta: TrialCta): {
  short: string;
  action: string;
  sentence: string;
  href: string;
  /** Panel de quien recién llega (sin plan ni reservas). */
  banner: string;
} {
  if (cta.kind === "buy") {
    const price = formatMoney(cta.amountCents, cta.currency);
    return {
      short: `Clase de prueba (${price})`,
      action: `Comprar clase de prueba (${price})`,
      sentence: `Tu primera clase de prueba cuesta ${price}. Cómprala y resérvala en una clase marcada como clase de prueba.`,
      href: `/panel/tienda?plan=${cta.planId}`,
      banner: `Tu primera clase de prueba cuesta ${price}.`,
    };
  }
  if (cta.kind === "book") {
    return {
      short: "Reserva tu clase de prueba",
      action: "Reservar tu clase de prueba",
      sentence: "Ya tienes tu clase de prueba. Resérvala en una clase marcada como clase de prueba.",
      href: "/panel",
      banner: "Ya tienes tu clase de prueba. Resérvala en el calendario.",
    };
  }
  return {
    short: "Clase de prueba gratis",
    action: "Reservar clase de prueba gratis",
    sentence: "Puedes reservar una clase de prueba gratis.",
    href: "/panel",
    banner: "Tu primera clase de prueba es gratis.",
  };
}

/** Páginas públicas: CTA de la prueba a partir de los planes ya cargados (plan `isTrial` activo = pagada). */
export function publicTrialCta(plans: { id: string; isTrial: boolean; amountCents: number; currency: string }[]): {
  label: string;
  hint: string;
  href: string;
} | null {
  const trial = plans.find((p) => p.isTrial);
  if (!trial) return null;
  const price = formatMoney(trial.amountCents, trial.currency);
  return {
    label: `Comprar clase de prueba (${price})`,
    hint: `Tu primera clase de prueba cuesta ${price}. Ven a conocer el espacio.`,
    href: `/panel/tienda?plan=${trial.id}`,
  };
}
