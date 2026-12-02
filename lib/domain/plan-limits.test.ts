import { describe, it, expect } from "vitest";
import {
  addValidityPeriod,
  checkPlanLimits,
  monthIndexAt,
  monthStartAt,
  planLimitMessage,
  type FreezeInterval,
  type LimitReservation,
} from "./plan-limits";
import { validUntilAfterFreeze } from "./user-plan";

const TZ = "America/Santiago";
const d = (iso: string) => new Date(iso);
const freeze = (from: string, to: string | null): FreezeInterval => ({
  frozenAt: d(from),
  unfrozenAt: to ? d(to) : null,
});
const res = (iso: string, status: LimitReservation["status"] = "CONFIRMED"): LimitReservation => ({
  classStartsAt: d(iso),
  status,
});

// Compra 15 ene 2027 10:00 Chile (verano, UTC-3).
const FROM = d("2027-01-15T13:00:00Z");

describe("ventanas mensuales sin freeze", () => {
  it("M1: el 14 feb 23:00 Chile sigue en el mes 0; el 15 feb 10:00 abre el mes 1", () => {
    expect(monthIndexAt(FROM, d("2027-02-15T02:00:00Z"), [])).toBe(0);
    expect(monthIndexAt(FROM, d("2027-02-15T13:00:00Z"), [])).toBe(1);
  });

  it("M2: comprar el 31 sigue la misma aritmética que la vigencia (31 ene + 1 mes = 3 mar)", () => {
    const from = d("2027-01-31T15:00:00Z");
    expect(monthStartAt(from, 1, [])).toEqual(addValidityPeriod(from, "MONTHLY"));
    expect(monthStartAt(from, 1, [])).toEqual(d("2027-03-03T15:00:00Z"));
    expect(monthStartAt(from, 3, [])).toEqual(addValidityPeriod(from, "QUARTERLY"));
  });

  it("M3: los meses cruzan el año", () => {
    const from = d("2026-12-15T13:00:00Z");
    expect(monthStartAt(from, 1, [])).toEqual(d("2027-01-15T13:00:00Z"));
    expect(monthIndexAt(from, d("2027-02-20T13:00:00Z"), [])).toBe(2);
    expect(monthStartAt(from, 3, [])).toEqual(d("2027-03-15T13:00:00Z"));
  });

  it("M4: validFrom cae en el mes 0 y el último ms del mes 0 también", () => {
    expect(monthIndexAt(FROM, FROM, [])).toBe(0);
    expect(monthIndexAt(FROM, new Date(monthStartAt(FROM, 1, [])!.getTime() - 1), [])).toBe(0);
  });

  it("M5: el cambio de hora de Chile (abril) no corre la ventana", () => {
    const from = d("2027-03-10T13:00:00Z");
    expect(monthIndexAt(from, d("2027-04-10T12:59:59.999Z"), [])).toBe(0);
    expect(monthIndexAt(from, d("2027-04-10T13:00:00Z"), [])).toBe(1);
  });
});

describe("ventanas mensuales con freeze", () => {
  const F1 = freeze("2027-02-01T13:00:00Z", "2027-02-15T13:00:00Z"); // 14 días en el mes 0

  it("F1: un freeze de 14 días en el mes 0 lo alarga hasta el 1 mar", () => {
    expect(monthStartAt(FROM, 1, [F1])).toEqual(d("2027-03-01T13:00:00Z"));
    expect(monthIndexAt(FROM, d("2027-02-28T13:00:00Z"), [F1])).toBe(0);
    expect(monthIndexAt(FROM, d("2027-03-01T13:00:00Z"), [F1])).toBe(1);
  });

  it("F2: un freeze en el mes 1 no toca el mes 0 y alarga solo el mes 1", () => {
    const f = freeze("2027-03-01T13:00:00Z", "2027-03-08T13:00:00Z"); // 7 días
    expect(monthStartAt(FROM, 1, [f])).toEqual(d("2027-02-15T13:00:00Z"));
    expect(monthStartAt(FROM, 2, [f])).toEqual(d("2027-03-22T13:00:00Z"));
  });

  it("F3: dos freezes en meses distintos acumulan el corrimiento", () => {
    const f2 = freeze("2027-03-10T13:00:00Z", "2027-03-20T13:00:00Z"); // 10 días en el mes 1
    expect(monthStartAt(FROM, 1, [F1, f2])).toEqual(d("2027-03-01T13:00:00Z"));
    expect(monthStartAt(FROM, 2, [F1, f2])).toEqual(d("2027-04-08T13:00:00Z"));
    expect(monthStartAt(FROM, 3, [F1, f2])).toEqual(d("2027-05-09T13:00:00Z"));
  });

  it("F4: dos freezes en el mismo mes lo alargan por la suma", () => {
    const a = freeze("2027-02-01T13:00:00Z", "2027-02-05T13:00:00Z");
    const b = freeze("2027-02-08T13:00:00Z", "2027-02-10T13:00:00Z");
    expect(monthStartAt(FROM, 1, [b, a])).toEqual(d("2027-02-21T13:00:00Z"));
  });

  it("F5: con freeze abierto, todo lo que cae durante el freeze queda en el mes donde se congeló", () => {
    const open = freeze("2027-02-01T13:00:00Z", null);
    expect(monthIndexAt(FROM, d("2027-02-10T13:00:00Z"), [open])).toBe(0);
    expect(monthIndexAt(FROM, d("2027-03-20T13:00:00Z"), [open])).toBe(0);
  });

  it("F6: freeze de 0 días no corre nada", () => {
    const zero = freeze("2027-02-01T13:00:00Z", "2027-02-01T13:00:00Z");
    expect(monthStartAt(FROM, 1, [zero])).toEqual(d("2027-02-15T13:00:00Z"));
  });

  it("F7: un freeze que cruza el borde del mes corre el borde entero", () => {
    const f = freeze("2027-02-10T13:00:00Z", "2027-02-20T13:00:00Z"); // 10 días, cruza el 15
    expect(monthStartAt(FROM, 1, [f])).toEqual(d("2027-02-25T13:00:00Z"));
    expect(monthIndexAt(FROM, d("2027-02-18T13:00:00Z"), [f])).toBe(0);
    expect(monthIndexAt(FROM, d("2027-02-25T13:00:00Z"), [f])).toBe(1);
  });

  it("F8: el fin del mes 2 coincide siempre con el vencimiento corrido por los freezes", () => {
    const f2 = freeze("2027-03-10T13:00:00Z", "2027-03-20T13:00:00Z");
    for (const freezes of [[], [F1], [F1, f2]]) {
      let validUntil: Date | null = addValidityPeriod(FROM, "QUARTERLY");
      for (const f of freezes) {
        validUntil = validUntilAfterFreeze(
          { validUntil, frozenAt: f.frozenAt, subscriptionId: null },
          f.unfrozenAt!,
        );
      }
      expect(monthStartAt(FROM, 3, freezes)).toEqual(validUntil);
    }
  });
});

describe("checkPlanLimits", () => {
  const base = {
    validFrom: FROM,
    validUntil: addValidityPeriod(FROM, "QUARTERLY"),
    freezes: [] as FreezeInterval[],
    timeZone: TZ,
  };
  const noLimits = { perDay: null, perWeek: null, perMonth: null };

  it("D1: 23:30 Chile cuenta en ese día, no en el día UTC siguiente", () => {
    const limits = { ...noLimits, perDay: 1 };
    const booking = d("2027-02-11T02:30:00Z"); // 10 feb 23:30 Chile
    expect(
      checkPlanLimits({ ...base, limits, classStartsAt: booking, reservations: [res("2027-02-10T15:00:00Z")] }).ok,
    ).toBe(false);
    expect(
      checkPlanLimits({ ...base, limits, classStartsAt: booking, reservations: [res("2027-02-11T15:00:00Z")] }).ok,
    ).toBe(true);
  });

  it("S1: domingo 23:00 y lunes 08:00 (Chile) son semanas distintas", () => {
    const r = checkPlanLimits({
      ...base,
      limits: { ...noLimits, perWeek: 1 },
      classStartsAt: d("2027-02-15T11:00:00Z"), // lunes 15 feb 08:00
      reservations: [res("2027-02-15T02:00:00Z")], // domingo 14 feb 23:00
    });
    expect(r.ok).toBe(true);
  });

  it("S2: la semana de lunes a domingo cruza el año", () => {
    const r = checkPlanLimits({
      ...base,
      validFrom: d("2026-12-01T13:00:00Z"),
      limits: { ...noLimits, perWeek: 1 },
      classStartsAt: d("2027-01-02T13:00:00Z"), // sábado 2 ene
      reservations: [res("2026-12-31T13:00:00Z")], // jueves 31 dic, misma semana
    });
    expect(r.ok).toBe(false);
  });

  it("C1: CANCELLED no cuenta; CONFIRMED, ATTENDED, NO_SHOW y LATE_CANCELLED sí", () => {
    const limits = { ...noLimits, perMonth: 4 };
    const classStartsAt = d("2027-01-30T13:00:00Z");
    const counted = (["CONFIRMED", "ATTENDED", "NO_SHOW", "LATE_CANCELLED"] as const).map((s) =>
      res("2027-01-20T13:00:00Z", s),
    );
    expect(checkPlanLimits({ ...base, limits, classStartsAt, reservations: counted }).ok).toBe(false);
    const withCancelled = [...counted.slice(0, 3), res("2027-01-20T13:00:00Z", "CANCELLED")];
    expect(checkPlanLimits({ ...base, limits, classStartsAt, reservations: withCancelled }).ok).toBe(true);
  });

  it("C3: la reserva cuenta en el mes de la clase, no en el mes en que se reservó", () => {
    const limits = { ...noLimits, perMonth: 1 };
    // Ya tiene reservada una clase del mes 1 (aunque la reservó en el mes 0).
    const reservations = [res("2027-02-20T13:00:00Z")];
    expect(checkPlanLimits({ ...base, limits, classStartsAt: d("2027-01-25T13:00:00Z"), reservations }).ok).toBe(true);
    expect(checkPlanLimits({ ...base, limits, classStartsAt: d("2027-02-25T13:00:00Z"), reservations }).ok).toBe(false);
  });

  it("C4: con tope 12, la 12ª entra y la 13ª no", () => {
    const limits = { ...noLimits, perMonth: 12 };
    const eleven = Array.from({ length: 11 }, (_, i) => res(`2027-01-${String(16 + i).padStart(2, "0")}T13:00:00Z`));
    const classStartsAt = d("2027-02-10T13:00:00Z");
    expect(checkPlanLimits({ ...base, limits, classStartsAt, reservations: eleven }).ok).toBe(true);
    const twelve = [...eleven, res("2027-02-01T13:00:00Z")];
    expect(checkPlanLimits({ ...base, limits, classStartsAt, reservations: twelve }).ok).toBe(false);
  });

  it("C5: sin topes nunca rechaza", () => {
    const many = Array.from({ length: 40 }, () => res("2027-01-20T13:00:00Z"));
    expect(
      checkPlanLimits({ ...base, limits: noLimits, classStartsAt: d("2027-01-20T15:00:00Z"), reservations: many }).ok,
    ).toBe(true);
  });

  it("C6: con varios topes, informa el que se alcanzó", () => {
    const r = checkPlanLimits({
      ...base,
      limits: { perDay: 2, perWeek: 1, perMonth: 12 },
      classStartsAt: d("2027-01-21T13:00:00Z"), // jueves
      reservations: [res("2027-01-19T13:00:00Z")], // martes de la misma semana
    });
    expect(r).toMatchObject({ ok: false, period: "WEEK", max: 1 });
  });

  it("C7: renewsAt es el inicio del próximo día / lunes / mes activo", () => {
    const day = checkPlanLimits({
      ...base,
      limits: { ...noLimits, perDay: 1 },
      classStartsAt: d("2027-01-20T22:00:00Z"),
      reservations: [res("2027-01-20T13:00:00Z")],
    });
    expect(day).toMatchObject({ ok: false, period: "DAY", renewsAt: d("2027-01-21T03:00:00Z") }); // 21 ene 00:00 Chile

    const week = checkPlanLimits({
      ...base,
      limits: { ...noLimits, perWeek: 1 },
      classStartsAt: d("2027-01-21T13:00:00Z"),
      reservations: [res("2027-01-19T13:00:00Z")],
    });
    expect(week).toMatchObject({ ok: false, period: "WEEK", renewsAt: d("2027-01-25T03:00:00Z") }); // lunes 25 ene 00:00

    const month = checkPlanLimits({
      ...base,
      freezes: [freeze("2027-02-01T13:00:00Z", "2027-02-15T13:00:00Z")],
      limits: { ...noLimits, perMonth: 1 },
      classStartsAt: d("2027-02-20T13:00:00Z"),
      reservations: [res("2027-01-20T13:00:00Z")],
    });
    expect(month).toMatchObject({ ok: false, period: "MONTH", renewsAt: d("2027-03-01T13:00:00Z") });
  });

  it("C8: si el próximo mes empezaría después del vencimiento, renewsAt es null", () => {
    const r = checkPlanLimits({
      ...base,
      limits: { ...noLimits, perMonth: 1 },
      classStartsAt: d("2027-04-10T13:00:00Z"), // mes 2, el último
      reservations: [res("2027-04-01T13:00:00Z")],
    });
    expect(r).toMatchObject({ ok: false, period: "MONTH", renewsAt: null });
  });
});

describe("planLimitMessage", () => {
  it("mes con renovación: nombra el tope, el plan y la fecha (en la TZ del centro)", () => {
    const msg = planLimitMessage(
      { period: "MONTH", max: 12, renewsAt: d("2027-03-01T13:00:00Z") },
      "12 Clases al Mes (Trimestral)",
      TZ,
    );
    expect(msg).toBe(
      "Ya usaste tus 12 clases de este mes con tu plan 12 Clases al Mes (Trimestral). Se renueva el lunes 1 de marzo.",
    );
  });

  it("semana y día, singular", () => {
    expect(planLimitMessage({ period: "WEEK", max: 1, renewsAt: d("2027-01-25T03:00:00Z") }, "Clase Suelta", TZ)).toBe(
      "Ya usaste tu clase de esta semana con tu plan Clase Suelta. Se renueva el lunes 25 de enero.",
    );
    expect(planLimitMessage({ period: "DAY", max: 2, renewsAt: d("2027-01-21T03:00:00Z") }, "X", TZ)).toBe(
      "Ya usaste tus 2 clases de hoy con tu plan X. Se renueva el jueves 21 de enero.",
    );
  });

  it("C8: sin renovación antes del vencimiento no promete fecha", () => {
    expect(planLimitMessage({ period: "MONTH", max: 4, renewsAt: null }, "X", TZ)).toBe(
      "Ya usaste tus 4 clases de este mes con tu plan X.",
    );
  });

  it("admin reservando por el alumno: tercera persona", () => {
    expect(
      planLimitMessage({ period: "MONTH", max: 8, renewsAt: null }, "X", TZ, { onBehalfOfStudent: true }),
    ).toBe("El alumno ya usó sus 8 clases de este mes con su plan X.");
  });
});
