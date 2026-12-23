import type { IReservationRepository } from "@/lib/ports";
import type { FindByUserIdAndCenterPaginatedOptions } from "@/lib/ports/reservation-repository";
import type { Reservation, ReservationStatus } from "@/lib/domain";
import { prisma } from "./prisma";

function toDomainReservation(r: {
  id: string;
  userId: string;
  liveClassId: string;
  userPlanId: string | null;
  isTrial: boolean;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}): Reservation {
  return {
    id: r.id,
    userId: r.userId,
    liveClassId: r.liveClassId,
    userPlanId: r.userPlanId,
    isTrial: r.isTrial,
    status: r.status as ReservationStatus,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export const reservationRepository: IReservationRepository = {
  async findById(id: string) {
    const r = await prisma.reservation.findUnique({ where: { id } });
    return r ? toDomainReservation(r) : null;
  },

  async findByUserAndLiveClass(userId: string, liveClassId: string) {
    const r = await prisma.reservation.findUnique({
      where: { userId_liveClassId: { userId, liveClassId } },
    });
    return r ? toDomainReservation(r) : null;
  },

  async findByUserIdAndCenterPaginated(userId: string, options: FindByUserIdAndCenterPaginatedOptions) {
    const statusFilter =
      options.statuses && options.statuses.length > 0
        ? { status: { in: options.statuses } }
        : options.status
          ? { status: options.status }
          : {};
    const where = {
      userId,
      ...statusFilter,
      liveClass: { centerId: options.centerId },
    };
    const [items, total] = await Promise.all([
      prisma.reservation.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: options.limit,
        skip: options.offset,
      }),
      prisma.reservation.count({ where }),
    ]);
    return { items: items.map(toDomainReservation), total };
  },

  async countByUserAndStatus(userId: string, centerId: string, status: ReservationStatus, since: Date) {
    return prisma.reservation.count({
      where: {
        userId,
        status,
        updatedAt: { gte: since },
        liveClass: { centerId },
      },
    });
  },

  async findForPlanLimits(userPlanId: string) {
    const rows = await prisma.reservation.findMany({
      where: { userPlanId },
      select: { status: true, liveClass: { select: { startsAt: true } } },
    });
    return rows.map((r) => ({ classStartsAt: r.liveClass.startsAt, status: r.status }));
  },

  async existsForUserInCenter(userId: string, centerId: string) {
    const found = await prisma.reservation.findFirst({
      where: { userId, liveClass: { centerId } },
      select: { id: true },
    });
    return found !== null;
  },

  async hasTrialReservation(userId: string, centerId: string) {
    // "Ya usó su trial" = tiene alguna reserva con isTrial=true en el centro,
    // en cualquier estado que cuente como consumido: CONFIRMED, ATTENDED,
    // LATE_CANCELLED (canceló fuera del plazo), NO_SHOW (no asistió).
    // CANCELLED a tiempo libera la trial.
    const count = await prisma.reservation.count({
      where: {
        userId,
        isTrial: true,
        liveClass: { centerId },
        status: { in: ["CONFIRMED", "ATTENDED", "LATE_CANCELLED", "NO_SHOW"] },
      },
    });
    return count > 0;
  },

  async create(data: { userId: string; liveClassId: string; userPlanId?: string | null; isTrial?: boolean }) {
    const r = await prisma.reservation.create({
      data: {
        userId: data.userId,
        liveClassId: data.liveClassId,
        userPlanId: data.userPlanId ?? null,
        isTrial: data.isTrial ?? false,
      },
    });
    return toDomainReservation(r);
  },

  async reactivate(id: string, data: { userPlanId?: string | null; isTrial?: boolean }) {
    const r = await prisma.reservation.update({
      where: { id },
      data: {
        status: "CONFIRMED",
        userPlanId: data.userPlanId ?? null,
        isTrial: data.isTrial ?? false,
        // La fila reusada puede traer el recordatorio ya marcado como enviado;
        // sin resetear, el cron de "2h antes" se saltaría esta reserva.
        reminderSentAt: null,
      },
    });
    return toDomainReservation(r);
  },

  async updateStatus(id: string, status: ReservationStatus) {
    const r = await prisma.reservation.update({
      where: { id },
      data: { status },
    });
    return toDomainReservation(r);
  },

  async findActiveByLiveClassIds(liveClassIds: string[], centerId: string) {
    if (liveClassIds.length === 0) return [];
    const list = await prisma.reservation.findMany({
      where: {
        liveClassId: { in: liveClassIds },
        liveClass: { centerId },
        status: "CONFIRMED",
      },
    });
    return list.map(toDomainReservation);
  },

  async cancelActiveByLiveClassIds(liveClassIds: string[], centerId: string) {
    if (liveClassIds.length === 0) return 0;
    const result = await prisma.reservation.updateMany({
      where: {
        liveClassId: { in: liveClassIds },
        liveClass: { centerId },
        status: "CONFIRMED",
      },
      data: { status: "CANCELLED" },
    });
    return result.count;
  },
};
