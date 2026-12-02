import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  centerRepository: { findById: vi.fn() },
  userRepository: { findMembership: vi.fn() },
  userPlanRepository: { findByUserAndCenter: vi.fn() },
  reservationRepository: { existsForUserInCenter: vi.fn() },
  planRepository: {
    findManyByCenterId: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
    unarchive: vi.fn(),
  },
}));
vi.mock("@/lib/adapters/db", () => mocks);

import { isFirstTimer, getTrialOffer, setTrialPrice } from "./trial-class";

const trialPlan = (over: Record<string, unknown> = {}) => ({
  id: "trial-1",
  isTrial: true,
  amountCents: 5000,
  currency: "CLP",
  archivedAt: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.centerRepository.findById.mockResolvedValue({ id: "c1", allowTrialClassPerPerson: true, currency: "CLP" });
  mocks.userRepository.findMembership.mockResolvedValue({ isLegacyClient: false });
  mocks.userPlanRepository.findByUserAndCenter.mockResolvedValue([]);
  mocks.reservationRepository.existsForUserInCenter.mockResolvedValue(false);
});

describe("isFirstTimer", () => {
  it("P1: alumno nuevo → elegible", async () => {
    expect(await isFirstTimer("u1", "c1")).toBe(true);
  });
  it("P2: tuvo un plan (aunque esté vencido) → no", async () => {
    mocks.userPlanRepository.findByUserAndCenter.mockResolvedValue([{ id: "up", status: "EXPIRED" }]);
    expect(await isFirstTimer("u1", "c1")).toBe(false);
  });
  it("P3: tiene alguna reserva en el centro (cualquier estado) → no", async () => {
    mocks.reservationRepository.existsForUserInCenter.mockResolvedValue(true);
    expect(await isFirstTimer("u1", "c1")).toBe(false);
  });
  it("P4: cliente migrado → no", async () => {
    mocks.userRepository.findMembership.mockResolvedValue({ isLegacyClient: true });
    expect(await isFirstTimer("u1", "c1")).toBe(false);
  });
  it("P5: el centro no permite clase de prueba → no", async () => {
    mocks.centerRepository.findById.mockResolvedValue({ id: "c1", allowTrialClassPerPerson: false });
    expect(await isFirstTimer("u1", "c1")).toBe(false);
  });
});

describe("getTrialOffer", () => {
  it("modo pagado: devuelve el plan de prueba activo", async () => {
    mocks.planRepository.findManyByCenterId.mockResolvedValue([{ id: "p", isTrial: false }, trialPlan()]);
    expect(await getTrialOffer("c1")).toEqual({ planId: "trial-1", amountCents: 5000, currency: "CLP" });
  });
  it("modo gratis: sin plan de prueba activo → null", async () => {
    mocks.planRepository.findManyByCenterId.mockResolvedValue([{ id: "p", isTrial: false }]);
    expect(await getTrialOffer("c1")).toBeNull();
  });
});

describe("setTrialPrice", () => {
  it("C1: precio sin plan de prueba → crea uno de 1 clase, 30 días, LIVE, isTrial", async () => {
    mocks.planRepository.findManyByCenterId.mockResolvedValue([]);
    expect(await setTrialPrice("c1", 5000)).toEqual({});
    expect(mocks.planRepository.create).toHaveBeenCalledWith(
      "c1",
      expect.objectContaining({
        name: "Clase de prueba",
        type: "LIVE",
        amountCents: 5000,
        maxReservations: 1,
        validityDays: 30,
        billingMode: "ONE_TIME",
        isTrial: true,
      }),
    );
  });
  it("C2: precio con el plan archivado → lo desarchiva y actualiza el monto (sin duplicar)", async () => {
    mocks.planRepository.findManyByCenterId.mockResolvedValue([trialPlan({ archivedAt: new Date() })]);
    expect(await setTrialPrice("c1", 7000)).toEqual({});
    expect(mocks.planRepository.update).toHaveBeenCalledWith("trial-1", "c1", { amountCents: 7000 });
    expect(mocks.planRepository.unarchive).toHaveBeenCalledWith("trial-1", "c1");
    expect(mocks.planRepository.create).not.toHaveBeenCalled();
  });
  it("C3: precio 0 → archiva el plan de prueba (vuelve a gratis)", async () => {
    mocks.planRepository.findManyByCenterId.mockResolvedValue([trialPlan()]);
    expect(await setTrialPrice("c1", 0)).toEqual({});
    expect(mocks.planRepository.archive).toHaveBeenCalledWith("trial-1", "c1");
  });
  it("C4: precio negativo o no entero → error, sin tocar planes", async () => {
    mocks.planRepository.findManyByCenterId.mockResolvedValue([]);
    expect((await setTrialPrice("c1", -1)).error).toBeTruthy();
    expect((await setTrialPrice("c1", 50.5)).error).toBeTruthy();
    expect(mocks.planRepository.create).not.toHaveBeenCalled();
  });
});
