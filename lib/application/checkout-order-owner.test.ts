import { describe, it, expect, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  orderRepository: { findById: vi.fn() },
  centerRepository: { findById: vi.fn() },
}));
vi.mock("@/lib/adapters/db", () => mocks);
vi.mock("@/lib/adapters/payment", () => ({
  mercadoPagoPaymentAdapter: { createPreference: vi.fn(), getPayment: vi.fn() },
}));

import { createMpPreferenceForOrder } from "./checkout";

describe("createMpPreferenceForOrder", () => {
  it("no genera el pago de una orden ajena", async () => {
    mocks.orderRepository.findById.mockResolvedValue({ id: "o1", userId: "otro", centerId: "c2", status: "PENDING" });

    const result = await createMpPreferenceForOrder({ orderId: "o1", userId: "u1", baseUrl: "https://x.test" });

    expect(result).toEqual({ success: false, error: "Orden no encontrada" });
    expect(mocks.centerRepository.findById).not.toHaveBeenCalled();
  });
});
