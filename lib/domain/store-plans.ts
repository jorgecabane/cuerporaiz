import { PERIOD_MONTHS, type ValidityPeriod } from "./plan-limits";

/** Agrupación de planes en la tienda: switch por período + "Sin compromiso" (planes de 1 clase). */

const PERIOD_ORDER = ["MONTHLY", "QUARTERLY", "QUADRIMESTRAL", "SEMESTER", "ANNUAL"];

export const PERIOD_LABELS: Record<string, string> = {
  MONTHLY: "Mensual",
  QUARTERLY: "Trimestral",
  QUADRIMESTRAL: "Cuatrimestral",
  SEMESTER: "Semestral",
  ANNUAL: "Anual",
};

export const PERIOD_VALIDITY: Record<string, string> = {
  MONTHLY: "Vigencia 1 mes",
  QUARTERLY: "Vigencia 3 meses",
  QUADRIMESTRAL: "Vigencia 4 meses",
  SEMESTER: "Vigencia 6 meses",
  ANNUAL: "Vigencia 1 año",
};

type StorePlan = { validityPeriod: string | null; maxReservations: number | null };

export function groupStorePlans<T extends StorePlan>(plans: T[]) {
  const single = plans.filter((p) => p.maxReservations === 1);
  const rest = plans.filter((p) => p.maxReservations !== 1);
  const present = new Set(rest.map((p) => p.validityPeriod).filter((x): x is string => x != null));
  const periods = PERIOD_ORDER.filter((x) => present.has(x));
  return {
    /** Períodos presentes, de más corto a más largo. Switch solo si hay más de uno. */
    periods,
    single,
    forPeriod: (period: string) => rest.filter((p) => p.validityPeriod === period || p.validityPeriod == null),
  };
}

export type LiveModalityLabel = "PRESENTIAL" | "ONLINE" | "HYBRID" | "LIVE";

export const LIVE_MODALITY_LABELS: Record<LiveModalityLabel, string> = {
  PRESENTIAL: "Presencial",
  ONLINE: "Online",
  HYBRID: "Presencial y online",
  LIVE: "En vivo",
};

export function liveModalityLabel(value: LiveModalityLabel | undefined): string {
  return LIVE_MODALITY_LABELS[value ?? "LIVE"];
}

type PricedPlan = { amountCents: number; maxReservations: number | null; validityPeriod: string | null };

/** "$7.000 por clase": solo planes con cantidad fija de más de 1 clase. */
export function pricePerClass(plan: PricedPlan): number | null {
  if (plan.maxReservations == null || plan.maxReservations <= 1) return null;
  return Math.round(plan.amountCents / plan.maxReservations);
}

/** "Equivale a $88.333/mes": solo planes de más de 1 mes. */
export function monthlyEquivalent(plan: PricedPlan): number | null {
  const months = plan.validityPeriod ? (PERIOD_MONTHS[plan.validityPeriod as ValidityPeriod] ?? 1) : 1;
  return months > 1 ? Math.round(plan.amountCents / months) : null;
}

/** La clase de prueba (`isTrial`) solo la ve quien puede comprarla: su primera vez en el centro. */
export function visibleStorePlans<T extends { isTrial: boolean }>(plans: T[], canBuyTrial: boolean): T[] {
  return canBuyTrial ? plans : plans.filter((p) => !p.isTrial);
}
