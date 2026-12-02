/**
 * Topes de reservas por día / semana / mes de un plan.
 *
 * - Día y semana (lunes a domingo): calendario civil en la TZ del centro.
 * - Mes: ventanas desde `validFrom` medidas en "tiempo activo" (descontando
 *   freezes), así el mes en que se congela se alarga y los siguientes se corren.
 *   Con la misma aritmética que la vigencia, el fin del último mes coincide con
 *   el vencimiento corrido por `validUntilAfterFreeze`.
 */
import {
  civilDateTimeInTzToUtc,
  civilDayKeyInTz,
  civilDayOfWeekInTz,
} from "@/lib/datetime/civil-day";

export type ValidityPeriod = "MONTHLY" | "QUARTERLY" | "QUADRIMESTRAL" | "SEMESTER" | "ANNUAL";

export const PERIOD_MONTHS: Record<ValidityPeriod, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  QUADRIMESTRAL: 4,
  SEMESTER: 6,
  ANNUAL: 12,
};

export type FreezeInterval = { frozenAt: Date; unfrozenAt: Date | null };

export type LimitReservation = {
  classStartsAt: Date;
  status: "CONFIRMED" | "CANCELLED" | "LATE_CANCELLED" | "ATTENDED" | "NO_SHOW";
};

export type PlanLimits = { perDay: number | null; perWeek: number | null; perMonth: number | null };

export type LimitPeriod = "DAY" | "WEEK" | "MONTH";

export type PlanLimitResult =
  | { ok: true }
  | { ok: false; period: LimitPeriod; max: number; renewsAt: Date | null };

/** Suma meses en UTC (desborde de JS: 31 ene + 1 mes = 3 mar). */
function addMonthsUtc(from: Date, months: number): Date {
  const d = new Date(from);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}

export function addValidityPeriod(from: Date, period: ValidityPeriod): Date {
  return addMonthsUtc(from, PERIOD_MONTHS[period]);
}

/** ms congelados antes de `at` (un freeze abierto cuenta hasta `at`). */
function frozenMsBefore(at: Date, freezes: FreezeInterval[]): number {
  let ms = 0;
  for (const f of freezes) {
    if (f.frozenAt >= at) continue;
    const end = f.unfrozenAt && f.unfrozenAt < at ? f.unfrozenAt : at;
    ms += end.getTime() - f.frozenAt.getTime();
  }
  return ms;
}

/** Índice (0-based) del mes activo del plan en que cae `at`. */
export function monthIndexAt(validFrom: Date, at: Date, freezes: FreezeInterval[]): number {
  const active = new Date(at.getTime() - frozenMsBefore(at, freezes));
  let k = 0;
  while (k < 1200 && addMonthsUtc(validFrom, k + 1) <= active) k++;
  return k;
}

/** Instante real en que empieza el mes activo `k`. null si un freeze abierto lo deja indefinido. */
export function monthStartAt(validFrom: Date, k: number, freezes: FreezeInterval[]): Date | null {
  let t = addMonthsUtc(validFrom, k).getTime();
  const sorted = [...freezes].sort((a, b) => a.frozenAt.getTime() - b.frozenAt.getTime());
  for (const f of sorted) {
    if (f.frozenAt.getTime() >= t) break;
    if (!f.unfrozenAt) return null;
    t += f.unfrozenAt.getTime() - f.frozenAt.getTime();
  }
  return new Date(t);
}

function ymdParts(key: string): [number, number, number] {
  const [y, m, d] = key.split("-").map(Number);
  return [y, m, d];
}

function startOfDayAfter(at: Date, timeZone: string, plusDays: number): Date {
  const [y, m, d] = ymdParts(civilDayKeyInTz(at, timeZone));
  return civilDateTimeInTzToUtc(y, m, d + plusDays, 0, 0, timeZone);
}

function weekKey(at: Date, timeZone: string): string {
  const [y, m, d] = ymdParts(civilDayKeyInTz(at, timeZone));
  const sinceMonday = (civilDayOfWeekInTz(at, timeZone) + 6) % 7;
  return new Date(Date.UTC(y, m - 1, d - sinceMonday)).toISOString().slice(0, 10);
}

export function checkPlanLimits(input: {
  limits: PlanLimits;
  classStartsAt: Date;
  reservations: LimitReservation[];
  validFrom: Date;
  validUntil: Date | null;
  freezes: FreezeInterval[];
  timeZone: string;
}): PlanLimitResult {
  const { limits, classStartsAt: at, validFrom, validUntil, freezes, timeZone } = input;
  const counted = input.reservations.filter((r) => r.status !== "CANCELLED").map((r) => r.classStartsAt);

  const checks: { period: LimitPeriod; max: number | null; same: (x: Date) => boolean; renewsAt: () => Date | null }[] = [
    {
      period: "DAY",
      max: limits.perDay,
      same: (x) => civilDayKeyInTz(x, timeZone) === civilDayKeyInTz(at, timeZone),
      renewsAt: () => startOfDayAfter(at, timeZone, 1),
    },
    {
      period: "WEEK",
      max: limits.perWeek,
      same: (x) => weekKey(x, timeZone) === weekKey(at, timeZone),
      renewsAt: () => startOfDayAfter(at, timeZone, 7 - ((civilDayOfWeekInTz(at, timeZone) + 6) % 7)),
    },
    {
      period: "MONTH",
      max: limits.perMonth,
      same: (x) => monthIndexAt(validFrom, x, freezes) === monthIndexAt(validFrom, at, freezes),
      renewsAt: () => monthStartAt(validFrom, monthIndexAt(validFrom, at, freezes) + 1, freezes),
    },
  ];

  for (const c of checks) {
    if (c.max == null) continue;
    if (counted.filter(c.same).length < c.max) continue;
    const renewsAt = c.renewsAt();
    const beforeEnd = renewsAt && (!validUntil || renewsAt < validUntil) ? renewsAt : null;
    return { ok: false, period: c.period, max: c.max, renewsAt: beforeEnd };
  }
  return { ok: true };
}

const SCOPE: Record<LimitPeriod, string> = { DAY: "de hoy", WEEK: "de esta semana", MONTH: "de este mes" };

/** "Ya usaste tus 12 clases de este mes con tu plan X. Se renueva el lunes 1 de marzo." */
export function planLimitMessage(
  limit: { period: LimitPeriod; max: number; renewsAt: Date | null },
  planName: string,
  timeZone: string,
  { onBehalfOfStudent = false } = {},
): string {
  const { period, max, renewsAt } = limit;
  const own = onBehalfOfStudent ? "su" : "tu";
  const count = max === 1 ? `${own} clase` : `${own}s ${max} clases`;
  const head = onBehalfOfStudent
    ? `El alumno ya usó ${count} ${SCOPE[period]} con su plan ${planName}.`
    : `Ya usaste ${count} ${SCOPE[period]} con tu plan ${planName}.`;
  if (!renewsAt) return head;
  const day = renewsAt.toLocaleDateString("es-CL", { timeZone, weekday: "long", day: "numeric", month: "long" });
  return `${head} Se renueva el ${day.replace(",", "")}.`;
}
