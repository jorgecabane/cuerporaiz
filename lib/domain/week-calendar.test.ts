import { describe, it, expect } from "vitest";
import { mondayOf, addDaysYmd, defaultDayIndex } from "./week-calendar";

describe("semana del calendario de /horarios", () => {
  it("mondayOf: la semana parte el lunes (también si hoy es domingo o lunes)", () => {
    expect(mondayOf("2026-12-01")).toBe("2026-11-30"); // martes → lunes 30
    expect(mondayOf("2026-12-06")).toBe("2026-11-30"); // domingo → lunes de esa misma semana
    expect(mondayOf("2026-11-30")).toBe("2026-11-30"); // lunes
    expect(mondayOf("2027-01-01")).toBe("2026-12-28"); // cruza el año
  });

  it("addDaysYmd suma días civiles", () => {
    expect(addDaysYmd("2026-12-28", 7)).toBe("2027-01-04");
  });

  it("defaultDayIndex: el primer día desde hoy que tiene clases", () => {
    const week = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
    // Hoy martes 1; hay clases lunes (pasado), miércoles y jueves → miércoles (índice 2).
    expect(defaultDayIndex(week, "2026-12-01", new Set(["2026-11-30", "2026-12-02", "2026-12-03"]))).toBe(2);
    // Hoy tiene clases → hoy.
    expect(defaultDayIndex(week, "2026-12-01", new Set(["2026-12-01"]))).toBe(1);
    // Sin clases desde hoy → hoy.
    expect(defaultDayIndex(week, "2026-12-01", new Set())).toBe(1);
    // Semana siguiente (hoy antes del lunes) → primer día con clases.
    expect(defaultDayIndex(week, "2026-11-28", new Set(["2026-12-04"]))).toBe(4);
  });
});
