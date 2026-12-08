import { describe, it, expect } from "vitest";
import { trialCtaCopy } from "./trial-cta";

describe("trialCtaCopy", () => {
  it("gratis: igual que hoy", () => {
    const c = trialCtaCopy({ kind: "free" });
    expect(c.short).toBe("Clase de prueba gratis");
    expect(c.href).toBe("/panel");
  });

  it("pagada: muestra el precio, lleva a comprarla y NUNCA dice gratis ni sin costo", () => {
    const c = trialCtaCopy({ kind: "buy", planId: "p-trial", amountCents: 5000, currency: "CLP" });
    expect(c.short).toBe("Clase de prueba ($5.000)");
    expect(c.action).toBe("Comprar clase de prueba ($5.000)");
    expect(c.href).toBe("/panel/tienda?plan=p-trial");
    for (const text of Object.values(c)) expect(text).not.toMatch(/gratis|sin costo/i);
  });

  it("ya la compró: invita a reservarla", () => {
    const c = trialCtaCopy({ kind: "book" });
    expect(c.action).toBe("Reservar tu clase de prueba");
    expect(c.sentence).not.toMatch(/gratis|sin costo/i);
  });
});

describe("banner del panel para quien recién llega", () => {
  it("pagada: dice el precio y lleva a comprarla", () => {
    const c = trialCtaCopy({ kind: "buy", planId: "p", amountCents: 5000, currency: "CLP" });
    expect(c.banner).toBe("Tu primera clase de prueba cuesta $5.000.");
  });
  it("gratis: lo dice", () => {
    expect(trialCtaCopy({ kind: "free" }).banner).toBe("Tu primera clase de prueba es gratis.");
  });
});
