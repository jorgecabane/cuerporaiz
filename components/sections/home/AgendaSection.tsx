"use client";

import { useState, useMemo } from "react";
import { AnimateIn } from "@/components/ui/AnimateIn";
import { CTAS } from "@/lib/constants/copy";
import { formatSpotsAvailable, spotsFillRatio } from "@/lib/domain/spots";
import { formatMoney } from "@/lib/domain/money";
import { defaultDayIndex } from "@/lib/domain/week-calendar";
import { useTimezone } from "@/components/providers/TimezoneProvider";
import { civilTodayAsLocalDate } from "@/lib/datetime/civil-day";

/* ─── Tipos ──────────────────────────────────────────────────────────────── */
type ClassItem = {
  time: string;
  type: string;
  duration: string;
  spotsUsed: number;
  spotsTotal: number;
  description?: string;
};

type LivePlan = {
  name: string;
  amountCents: number;
  currency: string;
  validityDays?: number;
  maxReservations?: number;
  highlight?: boolean;
};

type ScheduleClass = {
  time: string;
  type: string;
  duration: string;
  spotsUsed: number;
  spotsTotal: number;
  description?: string;
  dayOfWeek: number; // 0=dom, 1=lun...6=sáb
  /** "YYYY-MM-DD" en la TZ del centro; se usa con `weekStart`. */
  date?: string;
};

type AgendaSectionProps = {
  title?: string;
  /** null oculta la línea superior. */
  subtitle?: string | null;
  livePlans?: LivePlan[];
  classes?: ScheduleClass[];
  /** "h1" en /horarios (la sección es el contenido principal). */
  headingLevel?: "h1" | "h2";
  /** Link "Ver horarios completos" (home → /horarios). */
  fullScheduleHref?: string;
  /** Columna "Planes · Elige el tuyo". /horarios la apaga porque muestra los planes completos abajo. */
  showPlans?: boolean;
  /** Recuadro "¿Primera vez?". /horarios lo apaga porque tiene su propia sección. */
  showTrialHint?: boolean;
  /** Contenido bajo la lista de clases (en /horarios: política de cancelación). */
  footer?: React.ReactNode;
  /**
   * Semana de lunes a domingo ("YYYY-MM-DD" del lunes) en vez de "hoy + 7 días".
   * Los días pasados quedan deshabilitados y se abre el próximo día con clases.
   */
  weekStart?: string;
  /** Hoy ("YYYY-MM-DD", TZ del centro). Requerido con `weekStart`. */
  today?: string;
  /** Clase de prueba pagada (ver publicTrialCta). Sin esto, el recuadro dice que es gratis. */
  trialCta?: { label: string; hint: string; href: string } | null;
};

/* ─── Datos de horario por día de semana (0 = domingo) ───────────────────── */
const SCHEDULE: Record<number, ClassItem[]> = {
  0: [],
  1: [
    { time: "07:30", type: "Yoga Flow", duration: "60 min", spotsUsed: 3, spotsTotal: 12 },
    { time: "19:00", type: "Vinyasa", duration: "60 min", spotsUsed: 8, spotsTotal: 12 },
  ],
  2: [
    { time: "07:30", type: "Hatha Yoga", duration: "60 min", spotsUsed: 5, spotsTotal: 12 },
    { time: "19:30", type: "Yin Yoga", duration: "75 min", spotsUsed: 6, spotsTotal: 10 },
  ],
  3: [
    { time: "07:30", type: "Yoga Flow", duration: "60 min", spotsUsed: 2, spotsTotal: 12 },
    { time: "20:00", type: "Prácticas Somáticas", duration: "75 min", spotsUsed: 4, spotsTotal: 8 },
  ],
  4: [
    { time: "07:30", type: "Hatha Yoga", duration: "60 min", spotsUsed: 7, spotsTotal: 12 },
    { time: "19:30", type: "Vinyasa", duration: "60 min", spotsUsed: 9, spotsTotal: 12 },
  ],
  5: [
    { time: "07:30", type: "Yoga Flow", duration: "60 min", spotsUsed: 1, spotsTotal: 12 },
  ],
  6: [
    { time: "09:00", type: "Hatha + Meditación", duration: "90 min", spotsUsed: 5, spotsTotal: 12 },
    { time: "10:30", type: "Yin Yoga", duration: "75 min", spotsUsed: 8, spotsTotal: 10 },
  ],
};

const DEFAULT_PLANS: LivePlan[] = [
  { name: "Clase suelta", amountCents: 12000, currency: "CLP", validityDays: 30, highlight: false },
  { name: "Pack 4 clases", amountCents: 36000, currency: "CLP", validityDays: 31, maxReservations: 4, highlight: false },
  { name: "Pack 6 clases", amountCents: 48000, currency: "CLP", validityDays: 31, maxReservations: 6, highlight: false },
  { name: "Pack 8 clases", amountCents: 60000, currency: "CLP", validityDays: 31, maxReservations: 8, highlight: false },
  { name: "Pack 12 clases", amountCents: 88000, currency: "CLP", validityDays: 31, maxReservations: 12, highlight: true },
  { name: "Ilimitado", amountCents: 96000, currency: "CLP", validityDays: 31, highlight: false },
];

const DAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTH_SHORT = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];
const DAY_LONG = [
  "Domingo", "Lunes", "Martes", "Miércoles",
  "Jueves", "Viernes", "Sábado",
];

function weekDays(weekStart: string): Date[] {
  const [y, m, d] = weekStart.split("-").map(Number);
  return Array.from({ length: 7 }, (_, i) => new Date(y, m - 1, d + i));
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ponytail: la home tiene ISR (revalidate 600), así que cerca de medianoche el HTML
// cacheado puede quedar hasta 10 min en "ayer"; mover el cálculo al cliente si importa.
function getUpcomingDays(tz: string, count = 7): Date[] {
  const today = civilTodayAsLocalDate(tz);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
}

function availabilityStyle(used: number, total: number): string {
  const ratio = used / total;
  if (used >= total) return "text-[var(--color-secondary)]";
  if (ratio >= 0.8) return "text-amber-600";
  return "text-[var(--color-text-muted)]";
}

function planNote(plan: LivePlan): string {
  const parts: string[] = [];
  if (plan.validityDays) {
    parts.push(`${plan.validityDays} días`);
  }
  if (!plan.maxReservations) {
    parts.push("clases ilimitadas");
  }
  return parts.join(", ");
}

/* ─── Componente ─────────────────────────────────────────────────────────── */
export function AgendaSection({
  title,
  subtitle,
  livePlans,
  classes: classesProp,
  headingLevel = "h2",
  fullScheduleHref,
  showPlans = true,
  showTrialHint = true,
  footer,
  weekStart,
  today,
  trialCta,
}: AgendaSectionProps) {
  const Heading = headingLevel;
  const tz = useTimezone();
  const days = useMemo(() => (weekStart ? weekDays(weekStart) : getUpcomingDays(tz, 7)), [weekStart, tz]);
  const isOnDay = (c: ScheduleClass, day: Date) =>
    weekStart ? c.date === ymd(day) : c.dayOfWeek === day.getDay();
  const isPast = (day: Date) => Boolean(weekStart && today && ymd(day) < today);
  const [selectedIdx, setSelectedIdx] = useState(() =>
    weekStart && today && classesProp
      ? defaultDayIndex(days.map(ymd), today, new Set(classesProp.flatMap((c) => (c.date ? [c.date] : []))))
      : 0
  );

  const selectedDay = days[selectedIdx];
  const dayOfWeek = selectedDay.getDay();

  // Use real classes from DB if provided, otherwise fallback to hardcoded
  const classes = classesProp
    ? classesProp.filter((c) => isOnDay(c, selectedDay))
    : (SCHEDULE[dayOfWeek] ?? []);

  const headingDate = `${DAY_LONG[dayOfWeek]} ${selectedDay.getDate()} de ${MONTH_SHORT[selectedDay.getMonth()]}`;

  const plans = livePlans ?? DEFAULT_PLANS;

  return (
    <section
      id="agenda"
      className="bg-[var(--color-surface)] px-[var(--space-4)] py-[var(--space-24)] md:px-[var(--space-8)] md:py-[var(--space-32)]"
      aria-labelledby="agenda-heading"
    >
      <div className="mx-auto max-w-6xl">
        {/* Encabezado */}
        {subtitle !== null && (
          <AnimateIn>
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-[var(--color-secondary)]">
              {subtitle ?? "Presencial"}
            </p>
          </AnimateIn>
        )}
        <AnimateIn delay={0.1}>
          <Heading
            id="agenda-heading"
            className="mt-[var(--space-3)] text-section font-display font-semibold text-[var(--color-primary)]"
          >
            {title ?? "Reserva tu lugar"}
          </Heading>
        </AnimateIn>

        {/* Layout 2 columnas en desktop */}
        <AnimateIn delay={0.18} className="mt-[var(--space-12)]">
          <div className={`grid grid-cols-1 gap-[var(--space-12)] ${showPlans ? "lg:grid-cols-[1fr_340px]" : ""}`}>

            {/* ── IZQUIERDA: Schedule ──────────────────────────── */}
            <div>
              {/* Date scroller */}
              <div
                className="flex gap-[var(--space-2)] overflow-x-auto pb-[var(--space-2)]"
                role="tablist"
                aria-label="Seleccionar día"
                style={{ scrollbarWidth: "none" }}
              >
                {days.map((day, i) => {
                  const isSelected = i === selectedIdx;
                  const past = isPast(day);
                  const hasClasses = classesProp
                    ? classesProp.some((c) => isOnDay(c, day))
                    : (SCHEDULE[day.getDay()] ?? []).length > 0;
                  return (
                    <button
                      key={i}
                      role="tab"
                      aria-selected={isSelected}
                      disabled={past}
                      onClick={() => setSelectedIdx(i)}
                      className={`flex min-w-[3.5rem] cursor-pointer flex-col disabled:cursor-not-allowed disabled:opacity-40 items-center rounded-[var(--radius-lg)] px-[var(--space-3)] py-[var(--space-3)] text-center transition-[color,background-color,border-color,box-shadow,transform] duration-[var(--duration-normal)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                        isSelected
                          ? "bg-[var(--color-primary)] text-white shadow-[var(--shadow-md)]"
                          : "bg-[var(--color-tertiary)] text-[var(--color-text-muted)] hover:bg-[var(--color-primary-light)] hover:text-[var(--color-primary)]"
                      }`}
                    >
                      <span className="text-[0.65rem] font-medium uppercase tracking-widest">
                        {DAY_SHORT[day.getDay()]}
                      </span>
                      <span className="mt-[var(--space-1)] text-lg font-semibold font-display leading-none">
                        {day.getDate()}
                      </span>
                      {/* Indicador de clases disponibles */}
                      <span
                        className={`mt-[var(--space-1)] h-1 w-1 rounded-full ${
                          hasClasses
                            ? isSelected
                              ? "bg-[var(--color-secondary)]"
                              : "bg-[var(--color-secondary)]/50"
                            : "bg-transparent"
                        }`}
                        aria-hidden
                      />
                    </button>
                  );
                })}
              </div>

              {/* Heading del día */}
              <p className="mt-[var(--space-6)] text-xs font-medium uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                {headingDate}
              </p>

              {/* Lista de clases */}
              <div
                className="mt-[var(--space-4)] divide-y divide-[var(--color-border)]"
                role="tabpanel"
                aria-label={`Clases del ${headingDate}`}
              >
                {classes.length === 0 ? (
                  <p className="py-[var(--space-8)] text-base text-[var(--color-text-muted)]">
                    Sin clases este día. Descansa, el cuerpo también lo necesita.
                  </p>
                ) : (
                  classes.map((c, i) => {
                    const isFull = c.spotsUsed >= c.spotsTotal;
                    return (
                      <div
                        key={`${c.time}-${c.type}-${i}`}
                        className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-[var(--space-4)] py-[var(--space-5)]"
                      >
                        {/* Hora */}
                        <span className="font-display text-lg font-semibold text-[var(--color-primary)]">
                          {c.time}
                        </span>

                        {/* Tipo, descripción, duración y cupos */}
                        <div className="min-w-0">
                          <span className="block font-medium text-[var(--color-text)]">
                            {c.type}
                          </span>
                          {c.description && (
                            <span className="block text-sm text-[var(--color-text-muted)]">
                              {c.description}
                            </span>
                          )}
                          <span className="mt-[var(--space-1)] flex flex-wrap items-center gap-x-[var(--space-3)] gap-y-[var(--space-1)] text-xs">
                            <span className="text-[var(--color-text-muted)]">{c.duration}</span>
                            <span className={availabilityStyle(c.spotsUsed, c.spotsTotal)}>
                              {formatSpotsAvailable(c.spotsTotal - c.spotsUsed, c.spotsTotal)}
                            </span>
                          </span>
                          <span
                            className="mt-[var(--space-2)] block h-1 w-full max-w-[10rem] overflow-hidden rounded-full bg-[var(--color-border)]"
                            aria-hidden
                          >
                            <span
                              className="block h-full rounded-full bg-[var(--color-primary)]"
                              style={{ width: `${spotsFillRatio(c.spotsTotal - c.spotsUsed, c.spotsTotal) * 100}%` }}
                            />
                          </span>
                        </div>

                        {/* Acción */}
                        {isFull ? (
                          <span className="text-xs text-[var(--color-text-muted)]">
                            Lista de espera
                          </span>
                        ) : (
                          <a
                            href="/auth/login?callbackUrl=/panel/reservas"
                            className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-[var(--space-4)] py-[var(--space-2)] text-xs font-medium text-[var(--color-text-muted)] transition-[color,background-color,border-color,transform] duration-[var(--duration-normal)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
                          >
                            Reservar
                          </a>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {fullScheduleHref && (
                <a
                  href={fullScheduleHref}
                  className="mt-[var(--space-6)] inline-flex text-sm font-medium text-[var(--color-secondary)] underline underline-offset-4"
                >
                  Ver horarios completos y tipos de clase →
                </a>
              )}

              {footer}

              {/* Clase de prueba */}
              {showTrialHint && (
                <div className="mt-[var(--space-8)] rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-tertiary)] p-[var(--space-6)]">
                  <p className="text-sm font-medium text-[var(--color-primary)]">
                    ¿Primera vez?
                  </p>
                  <p className="mt-[var(--space-1)] text-sm leading-relaxed text-[var(--color-text-muted)]">
                    {trialCta?.hint ?? "Agenda una clase de prueba sin costo y conoce el espacio."}
                  </p>
                  <a
                    href={trialCta?.href ?? "/auth/login?callbackUrl=/panel/reservas%3Ftrial%3D1"}
                    className="mt-[var(--space-4)] inline-flex items-center gap-[var(--space-2)] text-sm font-medium text-[var(--color-secondary)] underline underline-offset-4 decoration-[var(--color-secondary)]/40 transition-colors hover:decoration-[var(--color-secondary)]"
                  >
                    {trialCta?.label ?? CTAS.clasePrueba} →
                  </a>
                </div>
              )}
            </div>

            {/* ── DERECHA: Planes ──────────────────────────────── */}
            {showPlans && (
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-[var(--color-text-muted)]">
                  Planes
                </p>
                <h3 className="mt-[var(--space-2)] font-display text-2xl font-semibold text-[var(--color-primary)]">
                  Elige el tuyo
                </h3>

                <ul className="mt-[var(--space-6)] divide-y divide-[var(--color-border)]">
                  {plans.map((plan) => (
                    <li
                      key={plan.name}
                      className={`flex items-center justify-between py-[var(--space-4)] ${
                        plan.highlight
                          ? "rounded-[var(--radius-md)] px-[var(--space-3)] -mx-[var(--space-3)] bg-[var(--color-primary-light)]"
                          : ""
                      }`}
                    >
                      <div>
                        <span
                          className={`block text-sm font-medium ${
                            plan.highlight
                              ? "text-[var(--color-primary)]"
                              : "text-[var(--color-text)]"
                          }`}
                        >
                          {plan.name}
                          {plan.highlight && (
                            <span className="ml-[var(--space-2)] rounded-sm bg-[var(--color-secondary)] px-[var(--space-2)] py-px text-[0.6rem] font-semibold uppercase tracking-wider text-white">
                              Popular
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-[var(--color-text-muted)]">
                          {planNote(plan)}
                        </span>
                      </div>
                      <span className="font-display text-base font-semibold text-[var(--color-primary)]">
                        {formatMoney(plan.amountCents, plan.currency)}
                      </span>
                    </li>
                  ))}
                </ul>

                <a
                  href="/panel/tienda"
                  className="mt-[var(--space-6)] flex w-full items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary)] px-[var(--space-6)] py-[var(--space-4)] text-sm font-medium text-white transition-[color,background-color,box-shadow,transform] duration-[var(--duration-normal)] hover:bg-[var(--color-primary-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                >
                  Ver planes y comprar
                </a>

                <p className="mt-[var(--space-3)] text-center text-xs text-[var(--color-text-muted)]">
                  Pago seguro a través de MercadoPago
                </p>
              </div>
            )}

          </div>
        </AnimateIn>
      </div>
    </section>
  );
}
