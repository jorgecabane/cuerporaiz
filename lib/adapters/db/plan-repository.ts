import type { FindPlansOptions, IPlanRepository, Plan, PlanCreateInput, PlanUpdateInput } from "@/lib/ports";
import type { PlanType, BillingMode, ValidityPeriod } from "@/lib/ports/plan-repository";
import { prisma } from "./prisma";
import type { PlanType as PrismaPlanType, BillingMode as PrismaBillingMode, ValidityPeriod as PrismaValidityPeriod } from "@prisma/client";

function toDomain(p: {
  id: string;
  centerId: string;
  name: string;
  slug: string;
  description: string | null;
  amountCents: number;
  currency: string;
  type: PrismaPlanType;
  validityDays: number | null;
  validityPeriod: PrismaValidityPeriod | null;
  billingMode: PrismaBillingMode | null;
  recurringDiscountPercent: number | null;
  maxReservations: number | null;
  maxReservationsPerDay: number | null;
  maxReservationsPerWeek: number | null;
  maxReservationsPerMonth: number | null;
  archivedAt: Date | null;
  sortOrder: number;
  isPopular: boolean;
  isTrial: boolean;
}): Plan {
  return {
    id: p.id,
    centerId: p.centerId,
    name: p.name,
    slug: p.slug,
    description: p.description,
    amountCents: p.amountCents,
    currency: p.currency,
    type: (p.type === "PACK" ? "LIVE" : p.type === "MEMBERSHIP" ? "MEMBERSHIP_ON_DEMAND" : p.type) as PlanType,
    validityDays: p.validityDays,
    validityPeriod: p.validityPeriod as unknown as ValidityPeriod | null,
    billingMode: p.billingMode as unknown as BillingMode | null,
    recurringDiscountPercent: p.recurringDiscountPercent,
    maxReservations: p.maxReservations,
    maxReservationsPerDay: p.maxReservationsPerDay,
    maxReservationsPerWeek: p.maxReservationsPerWeek,
    maxReservationsPerMonth: p.maxReservationsPerMonth,
    archivedAt: p.archivedAt,
    sortOrder: p.sortOrder,
    isPopular: p.isPopular,
    isTrial: p.isTrial,
  };
}

export const planRepository: IPlanRepository = {
  async findById(id: string) {
    const p = await prisma.plan.findUnique({ where: { id } });
    return p ? toDomain(p) : null;
  },

  async findManyByIds(ids: string[]) {
    if (ids.length === 0) return [];
    const list = await prisma.plan.findMany({
      where: { id: { in: ids } },
    });
    return list.map(toDomain);
  },

  async findByCenterAndSlug(centerId: string, slug: string) {
    const p = await prisma.plan.findUnique({
      where: { centerId_slug: { centerId, slug } },
    });
    return p ? toDomain(p) : null;
  },

  async findManyByCenterId(centerId: string, options?: FindPlansOptions) {
    const list = await prisma.plan.findMany({
      where: {
        centerId,
        ...(options?.includeArchived ? {} : { archivedAt: null }),
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    return list.map(toDomain);
  },

  async create(centerId: string, data: PlanCreateInput) {
    const p = await prisma.plan.create({
      data: {
        centerId,
        name: data.name,
        slug: data.slug,
        description: data.description ?? null,
        amountCents: data.amountCents,
        currency: data.currency ?? "CLP",
        type: data.type as PrismaPlanType,
        validityDays: data.validityDays ?? null,
        validityPeriod: (data.validityPeriod ?? null) as PrismaValidityPeriod | null,
        billingMode: (data.billingMode ?? null) as PrismaBillingMode | null,
        recurringDiscountPercent: data.recurringDiscountPercent ?? null,
        maxReservations: data.maxReservations ?? null,
        maxReservationsPerDay: data.maxReservationsPerDay ?? null,
        maxReservationsPerWeek: data.maxReservationsPerWeek ?? null,
        maxReservationsPerMonth: data.maxReservationsPerMonth ?? null,
        ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
        ...(data.isPopular !== undefined && { isPopular: data.isPopular }),
        ...(data.isTrial !== undefined && { isTrial: data.isTrial }),
      },
    });
    return toDomain(p);
  },

  async update(id: string, centerId: string, data: PlanUpdateInput) {
    const p = await prisma.plan.findFirst({ where: { id, centerId } });
    if (!p) return null;
    const updated = await prisma.plan.update({
      where: { id },
      data: {
        ...(data.name != null && { name: data.name }),
        ...(data.slug != null && { slug: data.slug }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.amountCents != null && { amountCents: data.amountCents }),
        ...(data.currency != null && { currency: data.currency }),
        ...(data.type != null && { type: data.type as PrismaPlanType }),
        ...(data.validityDays !== undefined && { validityDays: data.validityDays }),
        ...(data.validityPeriod !== undefined && { validityPeriod: data.validityPeriod as PrismaValidityPeriod | null }),
        ...(data.billingMode !== undefined && { billingMode: data.billingMode as PrismaBillingMode | null }),
        ...(data.recurringDiscountPercent !== undefined && { recurringDiscountPercent: data.recurringDiscountPercent }),
        ...(data.maxReservations !== undefined && { maxReservations: data.maxReservations }),
        ...(data.maxReservationsPerDay !== undefined && { maxReservationsPerDay: data.maxReservationsPerDay }),
        ...(data.maxReservationsPerWeek !== undefined && { maxReservationsPerWeek: data.maxReservationsPerWeek }),
        ...(data.maxReservationsPerMonth !== undefined && { maxReservationsPerMonth: data.maxReservationsPerMonth }),
        ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
        ...(data.isPopular !== undefined && { isPopular: data.isPopular }),
        ...(data.isTrial !== undefined && { isTrial: data.isTrial }),
      },
    });
    return toDomain(updated);
  },

  async delete(id: string, centerId: string) {
    const p = await prisma.plan.findFirst({ where: { id, centerId } });
    if (!p) return false;
    await prisma.plan.delete({ where: { id } });
    return true;
  },

  async countDependents(id: string, centerId: string) {
    const [userPlans, orders, subs] = await Promise.all([
      prisma.userPlan.count({ where: { planId: id, centerId } }),
      prisma.order.count({ where: { planId: id, centerId } }),
      prisma.subscription.count({ where: { planId: id, centerId } }),
    ]);
    return userPlans + orders + subs;
  },

  async archive(id: string, centerId: string) {
    const p = await prisma.plan.findFirst({ where: { id, centerId } });
    if (!p) return null;
    const updated = await prisma.plan.update({
      where: { id },
      data: { archivedAt: new Date() },
    });
    return toDomain(updated);
  },

  async unarchive(id: string, centerId: string) {
    const p = await prisma.plan.findFirst({ where: { id, centerId } });
    if (!p) return null;
    const updated = await prisma.plan.update({
      where: { id },
      data: { archivedAt: null },
    });
    return toDomain(updated);
  },

  async reorder(centerId: string, orderedIds: string[]) {
    if (orderedIds.length === 0) return;
    await prisma.$transaction(
      orderedIds.map((id, index) =>
        prisma.plan.updateMany({
          where: { id, centerId },
          data: { sortOrder: index },
        })
      )
    );
  },

  async setPopular(id: string, centerId: string) {
    const p = await prisma.plan.findFirst({ where: { id, centerId } });
    if (!p) return null;
    const [, updated] = await prisma.$transaction([
      prisma.plan.updateMany({
        where: { centerId, id: { not: id }, isPopular: true },
        data: { isPopular: false },
      }),
      prisma.plan.update({ where: { id }, data: { isPopular: true } }),
    ]);
    return toDomain(updated);
  },

  async clearPopular(id: string, centerId: string) {
    const p = await prisma.plan.findFirst({ where: { id, centerId } });
    if (!p) return null;
    const updated = await prisma.plan.update({
      where: { id },
      data: { isPopular: false },
    });
    return toDomain(updated);
  },
};
