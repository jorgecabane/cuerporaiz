import type { Reservation, ReservationStatus } from "@/lib/domain";
import type { LimitReservation } from "@/lib/domain/plan-limits";

export interface FindByUserIdAndCenterPaginatedOptions {
  centerId: string;
  /** Un solo status (legacy). Ignorado si statuses está presente. */
  status?: ReservationStatus;
  /** Varios statuses. Si está presente, filtra por status in statuses. Si no se pasa nada, devuelve todas. */
  statuses?: ReservationStatus[];
  limit: number;
  offset: number;
}

export interface IReservationRepository {
  findById(id: string): Promise<Reservation | null>;
  findByUserAndLiveClass(userId: string, liveClassId: string): Promise<Reservation | null>;
  findByUserIdAndCenterPaginated(userId: string, options: FindByUserIdAndCenterPaginatedOptions): Promise<{ items: Reservation[]; total: number }>;
  /** Reservas activas (CONFIRMED) en clases del centro — usado para notificar cancelación batch. Ignora clases de otros centros. */
  findActiveByLiveClassIds(liveClassIds: string[], centerId: string): Promise<Reservation[]>;
  countByUserAndStatus(userId: string, centerId: string, status: ReservationStatus, since: Date): Promise<number>;
  hasTrialReservation(userId: string, centerId: string): Promise<boolean>;
  /** Tiene alguna reserva en el centro, en cualquier estado (elegibilidad de la clase de prueba). */
  existsForUserInCenter(userId: string, centerId: string): Promise<boolean>;
  /** Reservas de un UserPlan con la fecha de su clase, para topes por día/semana/mes. */
  findForPlanLimits(userPlanId: string): Promise<LimitReservation[]>;
  create(data: { userId: string; liveClassId: string; userPlanId?: string | null; isTrial?: boolean }): Promise<Reservation>;
  /**
   * Reactiva una reserva cancelada (vuelve a CONFIRMED con plan/trial nuevos).
   * Necesario porque @@unique([userId, liveClassId]) impide crear una segunda fila.
   */
  reactivate(id: string, data: { userPlanId?: string | null; isTrial?: boolean }): Promise<Reservation>;
  updateStatus(id: string, status: ReservationStatus): Promise<Reservation>;
  /** Marca las reservas CONFIRMED de estas clases del centro como CANCELLED. Retorna cantidad actualizada. */
  cancelActiveByLiveClassIds(liveClassIds: string[], centerId: string): Promise<number>;
}
