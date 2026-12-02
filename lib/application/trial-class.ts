/**
 * Clase de prueba gratis o pagada.
 * Modo pagado = existe un plan `isTrial` no archivado (lo administra Configuración);
 * su precio es el precio de la prueba. Sin plan activo, la prueba es gratis.
 */
import {
  centerRepository,
  planRepository,
  reservationRepository,
  userPlanRepository,
  userRepository,
} from "@/lib/adapters/db";

export type TrialOffer = { planId: string; amountCents: number; currency: string };

const TRIAL_VALIDITY_DAYS = 30;

/** Primera vez real en el centro: nunca tuvo un plan ni una reserva (y no es cliente migrado). */
export async function isFirstTimer(userId: string, centerId: string): Promise<boolean> {
  const center = await centerRepository.findById(centerId);
  if (!center?.allowTrialClassPerPerson) return false;
  const [membership, plans, hasReservations] = await Promise.all([
    userRepository.findMembership(userId, centerId),
    userPlanRepository.findByUserAndCenter(userId, centerId),
    reservationRepository.existsForUserInCenter(userId, centerId),
  ]);
  return !membership?.isLegacyClient && plans.length === 0 && !hasReservations;
}

async function findTrialPlan(centerId: string) {
  const plans = await planRepository.findManyByCenterId(centerId, { includeArchived: true });
  return plans.find((p) => p.isTrial) ?? null;
}

/** Precio de la prueba si es pagada; null si es gratis. */
export async function getTrialOffer(centerId: string): Promise<TrialOffer | null> {
  const plan = await findTrialPlan(centerId);
  if (!plan || plan.archivedAt) return null;
  return { planId: plan.id, amountCents: plan.amountCents, currency: plan.currency };
}

/** Configuración: 0 = gratis (archiva el plan de prueba); > 0 = crea o reactiva el plan con ese precio. */
export async function setTrialPrice(centerId: string, amountCents: number): Promise<{ error?: string }> {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    return { error: "El precio de la clase de prueba debe ser un número entero, 0 o mayor." };
  }
  const plan = await findTrialPlan(centerId);
  if (amountCents === 0) {
    if (plan && !plan.archivedAt) await planRepository.archive(plan.id, centerId);
    return {};
  }
  if (plan) {
    await planRepository.update(plan.id, centerId, { amountCents });
    if (plan.archivedAt) await planRepository.unarchive(plan.id, centerId);
    return {};
  }
  const center = await centerRepository.findById(centerId);
  await planRepository.create(centerId, {
    name: "Clase de prueba",
    slug: "clase-de-prueba",
    description: "Tu primera clase, para conocer el espacio y la práctica antes de elegir tu plan.",
    amountCents,
    currency: center?.currency ?? "CLP",
    type: "LIVE",
    validityDays: TRIAL_VALIDITY_DAYS,
    billingMode: "ONE_TIME",
    maxReservations: 1,
    isTrial: true,
  });
  return {};
}
