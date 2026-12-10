import { PERIOD_VALIDITY } from "./store-plans";

type FeaturePlan = {
  type: string;
  maxReservations: number | null;
  maxReservationsPerDay: number | null;
  maxReservationsPerWeek: number | null;
  maxReservationsPerMonth: number | null;
  validityDays: number | null;
  validityPeriod: string | null;
  packContents: string | null;
};

/** "1 clase" / "12 clases". */
export function classCountLabel(n: number): string {
  return n === 1 ? "1 clase" : `${n} clases`;
}

/** Lo que incluye un plan, en la tarjeta de la tienda y de /horarios. */
export function planFeatures(plan: FeaturePlan, showMonthly: boolean): string[] {
  const isLibrary = plan.type !== "LIVE";
  const features: string[] = [];
  if (isLibrary) {
    features.push(plan.packContents ?? "Acceso a toda la biblioteca");
  } else if (plan.maxReservations === 1) {
    // Plan de 1 clase: los topes por día/semana no aportan; la vigencia sí.
    features.push(classCountLabel(1));
  } else {
    features.push(plan.maxReservations != null ? `Máx. ${plan.maxReservations} clases` : "Clases ilimitadas");
    if (plan.maxReservationsPerDay != null) features.push(`Máx. ${plan.maxReservationsPerDay} por día`);
    if (plan.maxReservationsPerWeek != null) features.push(`Máx. ${plan.maxReservationsPerWeek} por semana`);
    if (plan.maxReservationsPerMonth != null) features.push(`Máx. ${plan.maxReservationsPerMonth} por mes`);
  }
  if (showMonthly) {
    features.push("Se renueva automáticamente");
  } else if (!isLibrary && plan.validityPeriod != null && PERIOD_VALIDITY[plan.validityPeriod]) {
    features.push(PERIOD_VALIDITY[plan.validityPeriod]);
  } else if (plan.validityDays != null) {
    features.push(`Válido ${plan.validityDays} días`);
  } else if (isLibrary && plan.validityPeriod == null) {
    features.push("Tuyas para siempre, sin vencimiento");
  }
  return features;
}
