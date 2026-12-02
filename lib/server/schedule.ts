import { prisma } from "@/lib/adapters/db";
import { groupStorePlans } from "@/lib/domain/store-plans";
import type { Plan } from "@/lib/ports/plan-repository";
import { summarizeScheduleByDiscipline } from "@/lib/domain/class-schedule-summary";
import { addDaysYmd, mondayOf } from "@/lib/domain/week-calendar";
import { civilDateTimeInTzToUtc, civilDayKeyInTz } from "@/lib/datetime/civil-day";

const WEEK_DAYS = 7;
const MAX_CLASSES = 50;
/** El sidebar muestra los primeros N (orden del admin); el resto está en la tienda. */
const MAX_SIDEBAR_PLANS = 6;

/**
 * Clases de los próximos 7 días (home y /horarios) + resumen de horario por
 * práctica ("Lunes y miércoles 08:00") calculado desde esas mismas clases.
 */
export async function loadWeekSchedule(centerId: string, timeZone: string) {
  const now = new Date();
  const weekFromNow = new Date(now);
  weekFromNow.setDate(weekFromNow.getDate() + WEEK_DAYS);
  const upcoming = await prisma.liveClass.findMany({
    where: { centerId, startsAt: { gte: now, lte: weekFromNow }, status: "ACTIVE" },
    include: {
      discipline: true,
      _count: { select: { reservations: { where: { status: "CONFIRMED" } } } },
    },
    orderBy: { startsAt: "asc" },
    take: MAX_CLASSES,
  });

  const classes = upcoming.map((c) => ({
    time: c.startsAt.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }),
    type: c.discipline?.name ?? c.title,
    description: c.discipline?.description ?? undefined,
    duration: `${c.durationMinutes} min`,
    spotsUsed: c._count.reservations,
    spotsTotal: c.maxCapacity,
    dayOfWeek: new Date(c.startsAt.toLocaleString("en-US", { timeZone })).getDay(),
  }));

  return { classes, scheduleByDiscipline: summarizeScheduleByDiscipline(upcoming, timeZone) };
}

/** Planes presenciales para el sidebar del calendario. */
export function toLivePlans(plans: Plan[]) {
  const live = plans.filter((p) => p.type === "LIVE");
  // Con mensuales y trimestrales, la barra lateral muestra solo el período más corto.
  const shortest = groupStorePlans(live).periods[0];
  return live
    .filter((p) => !shortest || p.validityPeriod == null || p.validityPeriod === shortest)
    .slice(0, MAX_SIDEBAR_PLANS)
    .map((p) => ({
      name: p.name,
      amountCents: p.amountCents,
      currency: p.currency,
      validityDays: p.validityDays ?? undefined,
      maxReservations: p.maxReservations ?? undefined,
      highlight: false,
    }));
}

function startOfDayUtc(ymd: string, timeZone: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return civilDateTimeInTzToUtc(y, m, d, 0, 0, timeZone);
}

/**
 * /horarios: semana de lunes a domingo (TZ del centro). Si ya no quedan clases esta
 * semana (ej. domingo en la noche), muestra la próxima.
 */
export async function loadMondayWeekSchedule(centerId: string, timeZone: string) {
  const now = new Date();
  const today = civilDayKeyInTz(now, timeZone);
  // Trae la semana entera: los días ya pasados sirven para el resumen por práctica
  // ("Martes 19:30 · …"); el calendario muestra solo lo que viene.
  const load = async (monday: string) => {
    const week = await prisma.liveClass.findMany({
      where: {
        centerId,
        startsAt: { gte: startOfDayUtc(monday, timeZone), lt: startOfDayUtc(addDaysYmd(monday, 7), timeZone) },
        status: "ACTIVE",
      },
      include: {
        discipline: true,
        _count: { select: { reservations: { where: { status: "CONFIRMED" } } } },
      },
      orderBy: { startsAt: "asc" },
      take: MAX_CLASSES,
    });
    return { monday, week, upcoming: week.filter((c) => c.startsAt >= now) };
  };
  let week = await load(mondayOf(today));
  if (week.upcoming.length === 0) week = await load(addDaysYmd(week.monday, 7));

  const classes = week.upcoming.map((c) => ({
    time: c.startsAt.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }),
    type: c.discipline?.name ?? c.title,
    description: c.discipline?.description ?? undefined,
    duration: `${c.durationMinutes} min`,
    spotsUsed: c._count.reservations,
    spotsTotal: c.maxCapacity,
    dayOfWeek: new Date(c.startsAt.toLocaleString("en-US", { timeZone })).getDay(),
    date: civilDayKeyInTz(c.startsAt, timeZone),
  }));
  return {
    weekStart: week.monday,
    today,
    classes,
    scheduleByDiscipline: summarizeScheduleByDiscipline(week.week, timeZone),
  };
}
