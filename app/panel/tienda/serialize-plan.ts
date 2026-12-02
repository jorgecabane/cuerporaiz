import type { Plan } from "@/lib/ports/plan-repository";
import type { SerializedPlan } from "./TiendaPlans";

/** Plan → props de la tarjeta de la tienda (también la usa /horarios). */
export function serializePlan(p: Plan, packContents: string | null = null): SerializedPlan {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    amountCents: p.amountCents,
    currency: p.currency,
    type: p.type as SerializedPlan["type"],
    validityDays: p.validityDays,
    validityPeriod: p.validityPeriod,
    billingMode: p.billingMode,
    recurringDiscountPercent: p.recurringDiscountPercent,
    maxReservations: p.maxReservations,
    maxReservationsPerDay: p.maxReservationsPerDay,
    maxReservationsPerWeek: p.maxReservationsPerWeek,
    maxReservationsPerMonth: p.maxReservationsPerMonth,
    isPopular: p.isPopular,
    packContents,
  };
}
