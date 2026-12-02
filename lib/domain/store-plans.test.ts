import { describe, it, expect } from "vitest";
import { groupStorePlans, liveModalityLabel, monthlyEquivalent, pricePerClass, visibleStorePlans } from "./store-plans";

type P = { id: string; validityPeriod: string | null; maxReservations: number | null };
const p = (id: string, validityPeriod: string | null, maxReservations: number | null = 8): P => ({
  id,
  validityPeriod,
  maxReservations,
});

describe("groupStorePlans", () => {
  const plans = [
    p("ilim-m", "MONTHLY", null),
    p("8-m", "MONTHLY"),
    p("8-t", "QUARTERLY", 24),
    p("suelta", "MONTHLY", 1),
    p("pack-dias", null, 6),
  ];

  it("T1: los períodos ignoran los planes de 1 clase y los sin período, ordenados de más corto a más largo", () => {
    expect(groupStorePlans(plans).periods).toEqual(["MONTHLY", "QUARTERLY"]);
  });

  it("filtra por período y mantiene siempre visibles los planes sin período", () => {
    const g = groupStorePlans(plans);
    expect(g.forPeriod("MONTHLY").map((x) => x.id)).toEqual(["ilim-m", "8-m", "pack-dias"]);
    expect(g.forPeriod("QUARTERLY").map((x) => x.id)).toEqual(["8-t", "pack-dias"]);
  });

  it("T2: con un solo período no hay switch", () => {
    expect(groupStorePlans([p("a", "MONTHLY"), p("b", "MONTHLY")]).periods).toEqual(["MONTHLY"]);
  });

  it("T3: los planes de 1 clase van a 'Sin compromiso'", () => {
    expect(groupStorePlans(plans).single.map((x) => x.id)).toEqual(["suelta"]);
  });
});

describe("liveModalityLabel", () => {
  it("T4: la etiqueta sale del centro; sin centro es 'En vivo'", () => {
    expect(liveModalityLabel("PRESENTIAL")).toBe("Presencial");
    expect(liveModalityLabel("ONLINE")).toBe("Online");
    expect(liveModalityLabel("HYBRID")).toBe("Presencial y online");
    expect(liveModalityLabel("LIVE")).toBe("En vivo");
    expect(liveModalityLabel(undefined)).toBe("En vivo");
  });
});

describe("anotaciones de precio", () => {
  const plan = (amountCents: number, maxReservations: number | null, validityPeriod: string | null) => ({
    amountCents,
    maxReservations,
    validityPeriod,
  });

  it("precio por clase: solo con cantidad fija de más de 1 clase", () => {
    expect(pricePerClass(plan(84000, 12, "MONTHLY"))).toBe(7000);
    expect(pricePerClass(plan(225000, 36, "QUARTERLY"))).toBe(6250);
    expect(pricePerClass(plan(175000, 24, "QUARTERLY"))).toBe(7292);
    expect(pricePerClass(plan(99000, null, "MONTHLY"))).toBeNull();
    expect(pricePerClass(plan(12000, 1, "MONTHLY"))).toBeNull();
  });

  it("equivalente mensual: solo en planes de más de 1 mes", () => {
    expect(monthlyEquivalent(plan(265000, null, "QUARTERLY"))).toBe(88333);
    expect(monthlyEquivalent(plan(110000, 12, "QUARTERLY"))).toBe(36667);
    expect(monthlyEquivalent(plan(84000, 12, "MONTHLY"))).toBeNull();
    expect(monthlyEquivalent(plan(40000, 6, null))).toBeNull();
  });
});

describe("clase de prueba en la tienda", () => {
  const plans = [
    { id: "suelta", isTrial: false },
    { id: "prueba", isTrial: true },
  ];
  it("T1: solo la ve quien puede comprarla (primera vez)", () => {
    expect(visibleStorePlans(plans, true).map((p) => p.id)).toEqual(["suelta", "prueba"]);
    expect(visibleStorePlans(plans, false).map((p) => p.id)).toEqual(["suelta"]);
  });
});
