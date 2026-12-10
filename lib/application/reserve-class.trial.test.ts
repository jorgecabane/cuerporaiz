import { describe, it, expect, vi, beforeEach } from "vitest";
import { reserveClassUseCase, getTrialCta } from "./reserve-class";
import type { LiveClass } from "@/lib/domain";

const mocks = vi.hoisted(() => ({
  reservationRepository: {
    countByUserAndStatus: vi.fn(async () => 0),
    hasTrialReservation: vi.fn(async () => false),
    findByUserAndLiveClass: vi.fn(async () => null),
    create: vi.fn(async (data: { userPlanId: string | null; isTrial: boolean }) => ({
      id: "res-new",
      userId: "u1",
      liveClassId: "lc-1",
      userPlanId: data.userPlanId,
      isTrial: data.isTrial,
      status: "CONFIRMED",
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
    reactivate: vi.fn(),
    findForPlanLimits: vi.fn(async () => []),
  },
  liveClassRepository: {
    findById: vi.fn(),
    countConfirmedReservations: vi.fn(async () => 0),
    countConfirmedTrialReservations: vi.fn(async () => 0),
    findByCenterId: vi.fn(async (): Promise<unknown[]> => []),
    countConfirmedByLiveClassIds: vi.fn(async () => new Map<string, number>()),
  },
  centerRepository: { findById: vi.fn() },
  userPlanRepository: {
    findActiveByUserAndCenter: vi.fn(async (): Promise<unknown[]> => []),
    incrementClassesUsed: vi.fn(),
    findFreezes: vi.fn(async () => []),
  },
  centerHolidayRepository: { findByCenterIdAndDate: vi.fn(async () => null) },
  userRepository: { findById: vi.fn(), findMembership: vi.fn(async () => ({ isLegacyClient: false })) },
  planRepository: { findById: vi.fn(), findManyByIds: vi.fn(async () => []) },
  siteConfigRepository: { findByCenterId: vi.fn(async () => null) },
  instructorRepository: { findById: vi.fn() },
  disciplineRepository: { findManyByCenterId: vi.fn(async () => []) },
  emailPreferenceRepository: { isEnabled: vi.fn(async () => false) },
  trial: { getTrialOffer: vi.fn(), isFirstTimer: vi.fn(async () => true) },
}));

vi.mock("@/lib/adapters/db", () => mocks);
vi.mock("./trial-class", () => mocks.trial);
vi.mock("@/lib/application/send-email", () => ({ sendEmailSafe: vi.fn() }));
vi.mock("@/lib/email/branding", () => ({ getEmailBranding: vi.fn(async () => ({ timezone: "America/Santiago" })) }));

const CLASS_AT = new Date("2027-02-10T13:00:00Z");
const trialClass = (over: Partial<LiveClass> = {}) =>
  ({
    id: "lc-1",
    centerId: "c1",
    title: "Vinyasa",
    startsAt: CLASS_AT,
    durationMinutes: 60,
    maxCapacity: 10,
    acceptsTrialReservations: true,
    trialCapacity: 2,
    status: "ACTIVE",
    ...over,
  }) as unknown as LiveClass;

const userPlan = (id: string, planId: string) => ({
  id,
  userId: "u1",
  planId,
  centerId: "c1",
  status: "ACTIVE",
  paymentStatus: "PAID",
  classesTotal: 1,
  classesUsed: 0,
  validFrom: new Date("2027-02-01T13:00:00Z"),
  validUntil: new Date("2027-03-03T13:00:00Z"),
  subscriptionId: null,
  frozenAt: null,
});

const plans: Record<string, unknown> = {
  "p-trial": { id: "p-trial", name: "Clase de prueba", type: "LIVE", isTrial: true },
  "p-normal": { id: "p-normal", name: "8 Clases al Mes", type: "LIVE", isTrial: false },
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-02-05T13:00:00Z"), toFake: ["Date"] });
  vi.clearAllMocks();
  mocks.liveClassRepository.findById.mockResolvedValue(trialClass());
  mocks.centerRepository.findById.mockResolvedValue({
    id: "c1",
    bookBeforeMinutes: 0,
    maxNoShowsPerMonth: 99,
    allowTrialClassPerPerson: true,
    timezone: "America/Santiago",
  });
  mocks.planRepository.findById.mockImplementation(async (id: string) => plans[id]);
  mocks.trial.getTrialOffer.mockResolvedValue({ planId: "p-trial", amountCents: 5000, currency: "CLP" });
  mocks.trial.isFirstTimer.mockResolvedValue(true);
  mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([]);
  mocks.liveClassRepository.countConfirmedTrialReservations.mockResolvedValue(0);
});

describe("clase de prueba pagada al reservar", () => {
  it("R1: con el plan de prueba en una clase que acepta prueba → reserva isTrial con su plan y descuenta", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([userPlan("up-trial", "p-trial")]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r.success).toBe(true);
    expect(mocks.reservationRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ userPlanId: "up-trial", isTrial: true }),
    );
    expect(mocks.userPlanRepository.incrementClassesUsed).toHaveBeenCalledWith("up-trial");
  });

  it("R2: el plan de prueba en una clase SIN prueba → rechazo claro, sin consumir", async () => {
    mocks.liveClassRepository.findById.mockResolvedValue(trialClass({ acceptsTrialReservations: false }));
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([userPlan("up-trial", "p-trial")]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r).toMatchObject({ success: false, code: "TRIAL_PLAN_WRONG_CLASS" });
    expect((r as { message: string }).message).toMatch(/clase de prueba/);
    expect(mocks.reservationRepository.create).not.toHaveBeenCalled();
  });

  it("R3: con prueba + otro plan, en una clase sin prueba usa el otro plan", async () => {
    mocks.liveClassRepository.findById.mockResolvedValue(trialClass({ acceptsTrialReservations: false }));
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([
      userPlan("up-trial", "p-trial"),
      userPlan("up-normal", "p-normal"),
    ]);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r.success).toBe(true);
    expect(mocks.reservationRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ userPlanId: "up-normal", isTrial: false }),
    );
  });

  it("R5: cupo de prueba lleno (2 de 2) → TRIAL_FULL, pagada", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([userPlan("up-trial", "p-trial")]);
    mocks.liveClassRepository.countConfirmedTrialReservations.mockResolvedValue(2);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r).toMatchObject({ success: false, code: "TRIAL_FULL" });
    expect(mocks.reservationRepository.create).not.toHaveBeenCalled();
  });

  it("R5b: cupo de prueba lleno → TRIAL_FULL también en modo gratis", async () => {
    mocks.trial.getTrialOffer.mockResolvedValue(null);
    mocks.liveClassRepository.countConfirmedTrialReservations.mockResolvedValue(2);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r).toMatchObject({ success: false, code: "TRIAL_FULL" });
  });

  it("R6: sin cupo de prueba definido (null) → no hay límite propio", async () => {
    mocks.trial.getTrialOffer.mockResolvedValue(null);
    mocks.liveClassRepository.findById.mockResolvedValue(trialClass({ trialCapacity: null }));
    mocks.liveClassRepository.countConfirmedTrialReservations.mockResolvedValue(9);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r.success).toBe(true);
    expect(mocks.reservationRepository.create).toHaveBeenCalledWith(expect.objectContaining({ isTrial: true, userPlanId: null }));
  });

  it("R7: en modo pagado, alguien sin plan NO puede tomar la prueba gratis → le dice que la compre", async () => {
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r).toMatchObject({ success: false, code: "NO_ACTIVE_PLAN" });
    expect((r as { message: string }).message).toMatch(/compra tu clase de prueba/i);
    expect(mocks.reservationRepository.create).not.toHaveBeenCalled();
  });

  it("modo gratis: quien no viene por primera vez (tuvo planes) no recibe la prueba gratis", async () => {
    mocks.trial.getTrialOffer.mockResolvedValue(null);
    mocks.trial.isFirstTimer.mockResolvedValue(false);
    const r = await reserveClassUseCase("u1", "c1", "lc-1");
    expect(r).toMatchObject({ success: false, code: "NO_ACTIVE_PLAN" });
    expect(mocks.reservationRepository.create).not.toHaveBeenCalled();
  });
});

describe("getTrialCta", () => {
  beforeEach(() => {
    mocks.liveClassRepository.findByCenterId.mockResolvedValue([trialClass()]);
    mocks.liveClassRepository.countConfirmedByLiveClassIds.mockResolvedValue(new Map());
  });

  it("ya compró la prueba → book", async () => {
    mocks.userPlanRepository.findActiveByUserAndCenter.mockResolvedValue([userPlan("up-trial", "p-trial")]);
    expect(await getTrialCta("u1", "c1")).toEqual({ kind: "book" });
  });
  it("primera vez + modo pagado → buy con el precio", async () => {
    expect(await getTrialCta("u1", "c1")).toEqual({ kind: "buy", planId: "p-trial", amountCents: 5000, currency: "CLP" });
  });
  it("primera vez + modo gratis + hay clases de prueba con cupo → free", async () => {
    mocks.trial.getTrialOffer.mockResolvedValue(null);
    expect(await getTrialCta("u1", "c1")).toEqual({ kind: "free" });
  });
  it("no viene por primera vez → sin CTA", async () => {
    mocks.trial.isFirstTimer.mockResolvedValue(false);
    expect(await getTrialCta("u1", "c1")).toBeNull();
  });
});
