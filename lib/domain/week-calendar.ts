/** Calendario semanal de /horarios: semana de lunes a domingo, en días civiles "YYYY-MM-DD". */

function toUtc(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysYmd(ymd: string, days: number): string {
  const d = toUtc(ymd);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Lunes de la semana del día dado. */
export function mondayOf(ymd: string): string {
  const sinceMonday = (toUtc(ymd).getUTCDay() + 6) % 7;
  return addDaysYmd(ymd, -sinceMonday);
}

/** Día seleccionado al abrir: el primero desde hoy con clases; si no hay, hoy (o el primero de la semana). */
export function defaultDayIndex(week: string[], todayYmd: string, daysWithClasses: Set<string>): number {
  const upcoming = week.findIndex((d) => d >= todayYmd && daysWithClasses.has(d));
  if (upcoming !== -1) return upcoming;
  const today = week.indexOf(todayYmd);
  return today !== -1 ? today : 0;
}
