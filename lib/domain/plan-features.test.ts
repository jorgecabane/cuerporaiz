import { describe, it, expect } from "vitest";
import { classCountLabel, planFeatures } from "./plan-features";

const live = (over: Record<string, unknown>) => ({
  type: "LIVE",
  maxReservations: null,
  maxReservationsPerDay: null,
  maxReservationsPerWeek: null,
  maxReservationsPerMonth: null,
  validityDays: null,
  validityPeriod: null,
  packContents: null,
  ...over,
});

describe("planFeatures", () => {
  it("plan de 1 clase: muestra '1 clase' y su vigencia (no los topes por día/semana)", () => {
    expect(planFeatures(live({ maxReservations: 1, validityDays: 30 }), false)).toEqual(["1 clase", "Válido 30 días"]);
    expect(
      planFeatures(live({ maxReservations: 1, validityPeriod: "MONTHLY", maxReservationsPerDay: 1, maxReservationsPerWeek: 1 }), false),
    ).toEqual(["1 clase", "Vigencia 1 mes"]);
  });

  it("plan normal: clases, topes y vigencia", () => {
    expect(planFeatures(live({ maxReservations: 36, maxReservationsPerMonth: 12, validityPeriod: "QUARTERLY" }), false)).toEqual([
      "Máx. 36 clases",
      "Máx. 12 por mes",
      "Vigencia 3 meses",
    ]);
  });
});

describe("classCountLabel", () => {
  it("singular o plural según el número", () => {
    expect(classCountLabel(1)).toBe("1 clase");
    expect(classCountLabel(12)).toBe("12 clases");
  });
});
