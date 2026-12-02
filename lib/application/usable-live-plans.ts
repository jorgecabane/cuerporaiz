import { planRepository, reservationRepository, userPlanRepository } from "@/lib/adapters/db";
import { isUserPlanUsable } from "@/lib/domain/user-plan";
import { checkPlanLimits, planLimitMessage, type PlanLimitResult } from "@/lib/domain/plan-limits";

type ActivePlan = Awaited<ReturnType<typeof userPlanRepository.findActiveByUserAndCenter>>[number];

export type CappedPlan = {
  userPlan: ActivePlan;
  planName: string;
  limit: Extract<PlanLimitResult, { ok: false }>;
};

/**
 * Planes LIVE con los que se puede reservar una clase. Separa los que ya alcanzaron
 * su tope por día/semana/mes (ver lib/domain/plan-limits.ts). Los planes sin topes
 * no agregan queries. La clase de prueba comprada (`isTrial`) solo cuenta en clases que aceptan prueba.
 */
export async function findUsableLivePlans(
  activePlans: ActivePlan[],
  liveClass: { startsAt: Date; acceptsTrialReservations: boolean },
  timeZone: string,
): Promise<{ usable: ActivePlan[]; capped: CappedPlan[]; trialIds: Set<string>; trialWrongClass: boolean }> {
  const classStartsAt = liveClass.startsAt;
  const usable: ActivePlan[] = [];
  const capped: CappedPlan[] = [];
  const trialIds = new Set<string>();
  let trialWrongClass = false;
  for (const up of activePlans) {
    if (!isUserPlanUsable(up)) continue;
    const plan = await planRepository.findById(up.planId);
    if (plan?.type !== "LIVE") continue;
    // La clase de prueba comprada solo sirve en clases que aceptan prueba.
    if (plan.isTrial) {
      if (!liveClass.acceptsTrialReservations) {
        trialWrongClass = true;
        continue;
      }
      trialIds.add(up.id);
    }
    const limits = {
      perDay: plan.maxReservationsPerDay ?? null,
      perWeek: plan.maxReservationsPerWeek ?? null,
      perMonth: plan.maxReservationsPerMonth ?? null,
    };
    if (limits.perDay == null && limits.perWeek == null && limits.perMonth == null) {
      usable.push(up);
      continue;
    }
    const [reservations, freezes] = await Promise.all([
      reservationRepository.findForPlanLimits(up.id),
      userPlanRepository.findFreezes(up.id),
    ]);
    const limit = checkPlanLimits({
      limits,
      classStartsAt,
      reservations,
      validFrom: up.validFrom,
      validUntil: up.validUntil,
      freezes,
      timeZone,
    });
    if (limit.ok) usable.push(up);
    else capped.push({ userPlan: up, planName: plan.name, limit });
  }
  return { usable, capped, trialIds, trialWrongClass };
}

export function cappedPlanMessage(
  capped: CappedPlan,
  timeZone: string,
  opts: { onBehalfOfStudent?: boolean } = {},
): string {
  return planLimitMessage(capped.limit, capped.planName, timeZone, opts);
}
