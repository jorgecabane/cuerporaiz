import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  centerRepository: { findById: vi.fn(async () => ({ id: "c1" })) },
  planRepository: { findById: vi.fn() },
  orderRepository: { create: vi.fn(async () => ({ id: "ord-1" })) },
  isFirstTimer: vi.fn(),
}));
vi.mock("@/lib/adapters/db", () => ({
  centerRepository: mocks.centerRepository,
  planRepository: mocks.planRepository,
  orderRepository: mocks.orderRepository,
}));
vi.mock("./trial-class", () => ({ isFirstTimer: mocks.isFirstTimer }));

import { createPendingOrderForPlan } from "./checkout";

const plan = (isTrial: boolean) => ({ id: "p1", centerId: "c1", amountCents: 5000, currency: "CLP", isTrial });

beforeEach(() => vi.clearAllMocks());

describe("createPendingOrderForPlan — clase de prueba", () => {
  it("K1: quien no viene por primera vez no puede comprar la clase de prueba", async () => {
    mocks.planRepository.findById.mockResolvedValue(plan(true));
    mocks.isFirstTimer.mockResolvedValue(false);
    const r = await createPendingOrderForPlan({ centerId: "c1", userId: "u1", planId: "p1" });
    expect(r).toEqual({ success: false, error: "La clase de prueba es solo para tu primera vez en el centro." });
    expect(mocks.orderRepository.create).not.toHaveBeenCalled();
  });

  it("K2: quien viene por primera vez sí puede (se crea la orden)", async () => {
    mocks.planRepository.findById.mockResolvedValue(plan(true));
    mocks.isFirstTimer.mockResolvedValue(true);
    const r = await createPendingOrderForPlan({ centerId: "c1", userId: "u1", planId: "p1" });
    expect(r).toEqual({ success: true, orderId: "ord-1" });
  });

  it("un plan normal no pasa por la regla de primera vez", async () => {
    mocks.planRepository.findById.mockResolvedValue(plan(false));
    await createPendingOrderForPlan({ centerId: "c1", userId: "u1", planId: "p1" });
    expect(mocks.isFirstTimer).not.toHaveBeenCalled();
    expect(mocks.orderRepository.create).toHaveBeenCalled();
  });
});
