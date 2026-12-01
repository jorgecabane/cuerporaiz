import { describe, it, expect } from "vitest";
import { groupStorePlans, liveModalityLabel } from "./store-plans";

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
