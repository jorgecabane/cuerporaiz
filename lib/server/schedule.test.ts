import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/adapters/db", () => ({ prisma: {} }));

import { toLivePlans } from "./schedule";
import type { Plan } from "@/lib/ports/plan-repository";

const plan = (name: string, isTrial = false) =>
  ({ name, type: "LIVE", isTrial, amountCents: 1000, currency: "CLP", validityPeriod: "MONTHLY", validityDays: null, maxReservations: 1 }) as unknown as Plan;

describe("toLivePlans (home)", () => {
  it("T2: la barra lateral del home no muestra la clase de prueba", () => {
    expect(toLivePlans([plan("Clase Suelta"), plan("Clase de prueba", true)]).map((p) => p.name)).toEqual(["Clase Suelta"]);
  });
});
