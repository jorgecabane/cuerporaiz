import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { centerRepository, planRepository, userPlanRepository } from "@/lib/adapters/db";
import { getPlanDisplayStatus, pickLapsedPlan } from "@/lib/domain/user-plan";
import { prisma } from "@/lib/adapters/db/prisma";
import { MisPlansTabs } from "@/app/planes/MisPlansTabs";
import type { MisPlanItem, PendingTransferItem } from "@/app/planes/MisPlansTabs";
import { TiendaPlans } from "./TiendaPlans";
import { liveModalityLabel } from "@/lib/domain/store-plans";
import type { SerializedPlan } from "./TiendaPlans";
import { getLibraryPacks } from "@/lib/application/get-library-packs";
import { describePackContents } from "@/lib/domain/library-pack";
import { pendingTransferOrderWhere, pendingTransferTicketWhere } from "@/lib/application/pending-transfers";

type Props = { searchParams: Promise<{ plan?: string }> };

export default async function TiendaPage({ searchParams }: Props) {
  const { plan: highlightPlanId } = await searchParams;
  const session = await auth();
  if (!session?.user?.centerId) {
    const target = highlightPlanId ? `/panel/tienda?plan=${highlightPlanId}` : "/panel/tienda";
    redirect(`/auth/login?callbackUrl=${encodeURIComponent(target)}`);
  }
  const centerId = session.user.centerId;
  const userId = session.user.id;

  const [center, plans, userPlans, pendingOrders, pendingTickets, libraryPacks] = await Promise.all([
    centerRepository.findById(centerId),
    planRepository.findManyByCenterId(centerId),
    userPlanRepository.findByUserAndCenter(userId, centerId),
    prisma.order.findMany({
      where: pendingTransferOrderWhere(centerId, userId),
      include: { plan: { select: { name: true } } },
      orderBy: { transferClaimedAt: "desc" },
    }),
    prisma.eventTicket.findMany({
      where: pendingTransferTicketWhere(centerId, userId),
      include: { event: { select: { title: true } } },
      orderBy: { transferClaimedAt: "desc" },
    }),
    getLibraryPacks(centerId),
  ]);
  const packByPlanId = new Map(libraryPacks.map((p) => [p.planId, p]));

  const pendingTransfers: PendingTransferItem[] = [
    ...pendingOrders.map((o) => ({
      id: o.id,
      kind: "plan" as const,
      itemName: o.plan?.name ?? "Plan",
      amountCents: o.amountCents,
      claimedAt: o.transferClaimedAt!.toISOString(),
    })),
    ...pendingTickets.map((t) => ({
      id: `ticket-${t.id}`,
      kind: "event" as const,
      itemName: t.event?.title ?? "Evento",
      amountCents: t.amountCents,
      claimedAt: t.transferClaimedAt!.toISOString(),
    })),
  ].sort((a, b) => b.claimedAt.localeCompare(a.claimedAt));

  const planMap = new Map(plans.map((p) => [p.id, p]));
  const missingPlanIds = [...new Set(userPlans.map((up) => up.planId))].filter(
    (id) => !planMap.has(id)
  );
  if (missingPlanIds.length > 0) {
    const missing = await planRepository.findManyByIds(missingPlanIds);
    for (const p of missing) planMap.set(p.id, p);
  }

  const now = new Date();
  const lapsedPlanId = pickLapsedPlan(userPlans, now)?.id ?? null;
  const misPlansItems: MisPlanItem[] = userPlans.map((up) => ({
    id: up.id,
    planId: up.planId,
    planName: planMap.get(up.planId)?.name ?? "Plan",
    displayStatus: getPlanDisplayStatus(up, now, center?.planExpiringNoticeDays, center?.timezone),
    isRecurring: !!up.subscriptionId,
    classesTotal: up.classesTotal,
    classesUsed: up.classesUsed,
    validFrom: up.validFrom.toISOString(),
    validUntil: up.validUntil?.toISOString() ?? null,
  }));

  const serializedPlans: SerializedPlan[] = plans.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    amountCents: p.amountCents,
    currency: p.currency,
    type: p.type,
    validityDays: p.validityDays,
    validityPeriod: p.validityPeriod,
    billingMode: p.billingMode,
    recurringDiscountPercent: p.recurringDiscountPercent,
    maxReservations: p.maxReservations,
    maxReservationsPerDay: p.maxReservationsPerDay,
    maxReservationsPerWeek: p.maxReservationsPerWeek,
    maxReservationsPerMonth: p.maxReservationsPerMonth,
    isPopular: p.isPopular,
    packContents: packByPlanId.has(p.id) ? describePackContents(packByPlanId.get(p.id)!) : null,
  }));

  return (
    <div className="mx-auto w-full max-w-3xl px-[var(--space-4)] py-[var(--space-8)] md:py-[var(--space-12)]">
      <h1 className="font-display text-section text-[var(--color-primary)] mb-2">
        Planes
      </h1>
      <p className="text-[var(--color-text-muted)] mb-8">
        Gestiona tus membresías y compra nuevos planes.
      </p>

      <div className="mb-12">
        <MisPlansTabs items={misPlansItems} pendingTransfers={pendingTransfers} lapsedPlanId={lapsedPlanId} />
      </div>

      <section id="planes-disponibles" aria-labelledby="planes-disponibles-heading" className="scroll-mt-[var(--space-8)]">
        <h2
          id="planes-disponibles-heading"
          className="font-display text-xl font-semibold text-[var(--color-primary)] mb-6"
        >
          Planes disponibles
        </h2>
        {plans.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6 border border-[var(--color-border)] animate-fade-in">
            <p className="text-[var(--color-text-muted)]">
              Este centro aún no tiene planes publicados.
            </p>
            <Button href="/panel" variant="secondary" className="mt-4">
              Volver al panel
            </Button>
          </div>
        ) : (
          <Suspense fallback={null}>
            <TiendaPlans
              plans={serializedPlans}
              liveLabel={liveModalityLabel(center?.liveModalityLabel)}
              highlightPlanId={highlightPlanId ?? null}
            />
          </Suspense>
        )}
      </section>

      <div className="mt-8">
        <Button href="/panel" variant="secondary">
          Volver al panel
        </Button>
      </div>
    </div>
  );
}
