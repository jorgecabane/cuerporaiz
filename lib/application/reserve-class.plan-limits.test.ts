import { describe, it, expect, vi, beforeEach } from "vitest";
import { reserveClassUseCase } from "./reserve-class";
import type { LiveClass } from "@/lib/domain";
import type { LimitReservation } from "@/lib/domain/plan-limits";

const mocks = vi.hoisted(() => ({
  reservationRepository: {
    countByUserAndStatus: vi.fn(async () => 0),
    hasTrialReservation: vi.fn(async () => false),
    findByUserAndLiveClass: vi.fn(async () => null),
    create: vi.fn(async (data: { userPlanId: string | null }) => ({
      id: "res-new",
      userId: "u1",
      liveClassId: "lc-1",
      userPlanId: data.userPlanId,
      isTrial: false,
      status: "CONFIRMED",
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
    reactivate: vi.fn(),
    findForPlanLimits: vi.fn<(upId: string) => Promise<LimitReservation[]>>(async () => []),
  },
  liveClassRepository: {
    findById: vi.fn(),
    countConfirmedReservations: vi.fn(async () => 0),
  },
  centerRepository: { findById: vi.fn() },
  userPlanRepository: {
    findActiveByUserAndCenter: vi.fn(),
    incrementClassesUsed: vi.fn(),
    findFreezes: vi.fn(async () => []),
  },
  centerHolidayRepository: { findByCenterIdAndDate: vi.fn(async () => null) },
  userRepository: { findById: vi.fn(), findMembership: vi.fn() },
  planRepository: { findById: vi.fn(), findManyByIds: vi.fn(async () => []) },
  siteConfigRepository: { findByCenterId: vi.fn(async () => null) },
  instructorRepository: { findById: vi.fn() },
  disciplineRepository: { findManyByCenterId: vi.fn(async () => []) },
  emailPreferenceRepository: { isEnabled: vi.fn(async () => false) },
}));

vi.mock("./trial-class", () => ({ getTrialOffer: vi.fn(async () => null), isFirstTimer: vi.fn(async () => true) }));
vi.mock("@/lib/adapters/db", () => mocks);
vi.mock("@/lib/application/send-email", () => ({ sendEmailSafe: vi.fn() }));
vi.mock("@/lib/email/branding", () => ({
  getEmailBranding: vi.fn(async () => ({ timezone: "America/Santiago" })),
}));

const CLASS_AT = new Date("2027-02-10T13:00:00Z"); // mes 0 de un plan comprado el 15 ene

const liveClass = {
  id: "lc-1",
  centerId: "c1",
  title: "Vinyasa",
  startsAt: CLASS_AT,
  durationMinutes: 60,
  maxCapacity: 20,
  acceptsTrialReservations: false,
  status: "ACTIVE",
} as unknown as LiveClass;

function userPlan(id: string, planId: string) {
  return {
    id,
    userId: "u1",
    planId,
    centerId: "c1",
    status: "ACTIVE",
    paymentStatus: "PAID",
    classesTotal: 36,
    classesUsed: 5,
    validFrom: new Date("2027-01-15T13:00:00Z"),
    validUntil: new Date("2027-04-15T13:00:00Z"),
    subscriptionId: null,
    frozenAt: null,
  };
}

function plan(id: string, perMonth: number | null) {
  return {
    id,
    name: id === "p-capped" ? "12 Clases (Trimestral)" : "Ilimitado",
    type: "LIVE",
    maxReservationsPerDay: null,
    maxReservationsPerWeek: null,
    maxReservationsPerMonth: perMonth,
  };
}

const twoThisMonth: LimitReservation[] = [
  { classStartsAt: new Date("2027-01-20T13:00:00Z"), status: "ATTENDED" },
  { classStartsAt: new Date("2027-02-01T13:00:00Z"), status: "CONFIRMED" },
];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-25T13:00:00Z"), toFake: ["Date"] });
  vi.clearAllMocks();
  mocks.liveClassRepository.findById.mockResolvedValue(liveClass);
  mocks.centerRepository.findById.mockResolvedValue({
    id: "c1",
    bookBeforeMinutes: 0,
    maxNoShowsPerMonth: 99,
    allowTrialClassPerPerson: true,
    timezone: "America/Santiago",
  });
  mocks.planRepository.findById.mockImplementation(async (id: string) =>
    plan(id, id === "p-capped" ? 2 : null),
  );
  mocks.reservationRepository.findForPlanLimits.mockImplementation(async (upId: string) =>
    upId === "up-capped" ? twoThisMonth : [],
  );
});

describe("reserveClassUseCase — topes de plan", () => {
  it("R1: único plan con tope alcanzado → PLAN_LIMIT_REACHED, sin reserva ni descuento", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([userPlan("up-capped", "p-capped")]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r).toMatchObject({ success: false, code: "PLAN_LIMIT_REACHED" });
    expect((r as { message: string }).message).toMatch(/2 clases de este mes.*15 de febrero/);
    expect(mocks.reservationRepository.create).not.toHaveBeenCalled();
    expect(mocks.userPlanRepository.incrementClassesUsed).not.toHaveBeenCalled();
  });

  it("R2: plan A con tope y plan B libre → reserva con B sin pedir selección", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([
      userPlan("up-capped", "p-capped"),
      userPlan("up-free", "p-free"),
    ]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r.success).toBe(true);
    expect(mocks.reservationRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ userPlanId: "up-free" }),
    );
  });

  it("R3: con dos libres y uno con tope, la selección ofrece solo los libres", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([
      userPlan("up-capped", "p-capped"),
      userPlan("up-free", "p-free"),
      userPlan("up-free-2", "p-free"),
    ]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r).toMatchObject({ success: false, code: "PLAN_SELECTION_REQUIRED" });
    const ids = (r as { plans: { id: string }[] }).plans.map((p) => p.id);
    expect(ids).toEqual(["up-free", "up-free-2"]);
  });

  it("R4: elegir explícitamente un plan con tope → PLAN_LIMIT_REACHED (no PLAN_NOT_VALID)", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([
      userPlan("up-capped", "p-capped"),
      userPlan("up-free", "p-free"),
    ]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1", "up-capped");
    expect(r).toMatchObject({ success: false, code: "PLAN_LIMIT_REACHED" });
  });

  it("R5: una reserva CANCELLED (a tiempo) de esa misma clase no ocupa el tope", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([userPlan("up-capped", "p-capped")]);
    mocks.reservationRepository.findForPlanLimits.mockResolvedValue([
      twoThisMonth[0],
      { classStartsAt: CLASS_AT, status: "CANCELLED" },
    ]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r.success).toBe(true);
  });

  it("R6: admin reservando por el alumno respeta el tope, con mensaje en tercera persona", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([userPlan("up-capped", "p-capped")]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1", undefined, { onBehalfOfStudent: true });
    expect(r).toMatchObject({ success: false, code: "PLAN_LIMIT_REACHED" });
    expect((r as { message: string }).message).toMatch(/^El alumno ya usó/);
  });

  it("R7: la reserva de prueba no consulta topes de plan", async () => {
    mocks.liveClassRepository.findById.mockResolvedValue({ ...liveClass, acceptsTrialReservations: true });
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([]);
    mocks.userRepository.findMembership.mockResolvedValue({ isLegacyClient: false });
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r.success).toBe(true);
    expect(mocks.reservationRepository.findForPlanLimits).not.toHaveBeenCalled();
  });

  it("C9: el tope total del plan sigue mandando aunque el mes tenga cupo", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([
      { ...userPlan("up-free", "p-capped"), classesUsed: 36 },
    ]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r).toMatchObject({ success: false, code: "NO_ACTIVE_PLAN" });
  });

  it("sin topes no consulta reservas ni freezes (no agrega queries a planes comunes)", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([userPlan("up-free", "p-free")]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r.success).toBe(true);
    expect(mocks.reservationRepository.findForPlanLimits).not.toHaveBeenCalled();
    expect(mocks.userPlanRepository.findFreezes).not.toHaveBeenCalled();
  });
});
