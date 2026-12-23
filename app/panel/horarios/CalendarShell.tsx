"use client";

import { useState, useEffect, useCallback, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, X } from "lucide-react";
import type { LiveClass, Discipline } from "@/lib/domain";
import type { Instructor } from "@/lib/ports/instructor-repository";
import { CalendarSkeleton, ListSkeleton } from "@/components/ui/Skeleton";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/Toast";
import { WeekCalendar, type CalendarEvent } from "./WeekCalendar";
import { DayCalendar } from "./DayCalendar";
import { MonthCalendar } from "./MonthCalendar";
import { ListCalendar } from "./ListCalendar";
import { batchCancelLiveClasses } from "./actions";
import { useTimezone } from "@/components/providers/TimezoneProvider";
import { localYmdFromDate } from "@/lib/datetime/local-ymd";
import { civilTodayAsLocalDate } from "@/lib/datetime/civil-day";

type ViewMode = "day" | "week" | "month" | "list";

const VIEW_LABELS: Record<ViewMode, string> = {
  day: "Día",
  week: "Semana",
  month: "Mes",
  list: "Lista",
};

interface Filters {
  disciplineId: string | null;
  instructorId: string | null;
  mode: "all" | "physical" | "online";
}

interface Props {
  centerId: string;
  calendarStartHour: number;
  calendarEndHour: number;
  weekStartDay: number;
  disciplines: Discipline[];
  instructors: Instructor[];
}

function startOfWeek(d: Date, weekStartDay: number): Date {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = (day - weekStartDay + 7) % 7;
  copy.setDate(copy.getDate() - diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function addDays(d: Date, n: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + n);
  return copy;
}

/**
 * Las fechas del calendario son días civiles a medianoche local del runtime
 * (ver civilTodayAsLocalDate). Se formatean como UTC-midnight con timeZone "UTC"
 * para que server (UTC) y browser (Chile) rendericen el mismo label.
 */
function formatCivilDate(d: Date, options: Intl.DateTimeFormatOptions): string {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
    .toLocaleDateString("es-CL", { ...options, timeZone: "UTC" });
}

function formatShortDate(d: Date): string {
  return formatCivilDate(d, { day: "numeric", month: "short" });
}

function formatMonthYear(d: Date): string {
  return formatCivilDate(d, { month: "long", year: "numeric" });
}

export function CalendarShell({
  calendarStartHour,
  calendarEndHour,
  weekStartDay,
  disciplines,
  instructors,
}: Props) {
  const router = useRouter();
  const tz = useTimezone();
  const [view, setView] = useState<ViewMode>("week");
  const [currentDate, setCurrentDate] = useState(() => civilTodayAsLocalDate(tz));
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [holidayDates, setHolidayDates] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<Filters>({
    disciplineId: null,
    instructorId: null,
    mode: "all",
  });
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [, startCancelTransition] = useTransition();

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelection() {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }

  const dateRange = useCallback((): { from: Date; to: Date } => {
    switch (view) {
      case "day":
        return { from: new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate()), to: addDays(currentDate, 1) };
      case "week": {
        const ws = startOfWeek(currentDate, weekStartDay);
        return { from: ws, to: addDays(ws, 7) };
      }
      case "month": {
        const ms = startOfMonth(currentDate);
        const me = new Date(ms.getFullYear(), ms.getMonth() + 1, 0);
        return { from: ms, to: addDays(me, 1) };
      }
      case "list":
        return { from: new Date(), to: addDays(new Date(), 30) };
    }
  }, [view, currentDate, weekStartDay]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { from, to } = dateRange();
    try {
      const [classRes, holidayRes, eventRes] = await Promise.all([
        fetch(`/api/admin/live-classes?from=${from.toISOString()}&to=${to.toISOString()}`),
        fetch("/api/admin/holidays"),
        fetch(`/api/events?from=${from.toISOString()}&to=${to.toISOString()}`),
      ]);
      if (classRes.ok) {
        const data = await classRes.json();
        setClasses(Array.isArray(data) ? data : []);
      }
      if (holidayRes.ok) {
        const hdata = await holidayRes.json();
        const dates = new Set<string>(
          (Array.isArray(hdata) ? hdata : []).map((h: { date: string }) =>
            new Date(h.date).toISOString().slice(0, 10)
          )
        );
        setHolidayDates(dates);
      }
      if (eventRes.ok) {
        const edata = await eventRes.json();
        setEvents(Array.isArray(edata) ? edata : []);
      }
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredClasses = classes.filter((c) => {
    if (filters.disciplineId && c.disciplineId !== filters.disciplineId) return false;
    if (filters.instructorId && c.instructorId !== filters.instructorId) return false;
    if (filters.mode === "physical" && c.isOnline) return false;
    if (filters.mode === "online" && !c.isOnline) return false;
    return true;
  });

  const selectedCount = selectedIds.size;
  const selectedWithReservationsNote = selectedCount > 0
    ? "Si alguna tiene alumnos con reserva, se les notificará por email."
    : "";

  function confirmBatchCancel() {
    const ids = Array.from(selectedIds);
    setShowCancelConfirm(false);
    startCancelTransition(async () => {
      try {
        const result = await batchCancelLiveClasses(ids);
        const cancelMsg = `${result.cancelledCount} clase${result.cancelledCount === 1 ? "" : "s"} cancelada${result.cancelledCount === 1 ? "" : "s"}`;
        const notifyMsg = result.notifiedCount > 0
          ? ` · ${result.notifiedCount} alumno${result.notifiedCount === 1 ? "" : "s"} notificado${result.notifiedCount === 1 ? "" : "s"}`
          : "";
        toast.success(`${cancelMsg}${notifyMsg}`);
        exitSelection();
        await fetchData();
      } catch {
        toast.error("No se pudieron cancelar las clases");
      }
    });
  }

  function navigate(dir: -1 | 0 | 1) {
    if (dir === 0) {
      setCurrentDate(civilTodayAsLocalDate(tz));
      return;
    }
    const d = new Date(currentDate);
    switch (view) {
      case "day": d.setDate(d.getDate() + dir); break;
      case "week": d.setDate(d.getDate() + dir * 7); break;
      case "month": d.setMonth(d.getMonth() + dir); break;
      case "list": d.setDate(d.getDate() + dir * 30); break;
    }
    setCurrentDate(d);
  }

  function getDateLabel(): string {
    switch (view) {
      case "day":
        return formatCivilDate(currentDate, { weekday: "long", day: "numeric", month: "long" });
      case "week": {
        const ws = startOfWeek(currentDate, weekStartDay);
        return `${formatShortDate(ws)} — ${formatShortDate(addDays(ws, 6))}`;
      }
      case "month":
        return formatMonthYear(currentDate);
      case "list":
        return "Próximos 30 días";
    }
  }

  function handleSlotClick(dayDate: Date, hour: number) {
    router.push(`/panel/horarios/nueva?date=${localYmdFromDate(dayDate)}&hour=${hour}`);
  }

  function handleDayClick(dayDate: Date) {
    router.push(`/panel/horarios/nueva?date=${localYmdFromDate(dayDate)}`);
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <h1 className="font-display text-section text-[var(--color-primary)]">
          Horarios
        </h1>
        <Link
          href="/panel/horarios/nueva"
          className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
        >
          + Nueva clase
        </Link>
      </div>

      {/* View switcher + Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {/* View tabs */}
        <div className="flex rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
          {(["day", "week", "month", "list"] as ViewMode[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                view === v
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-primary-light)]"
              }`}
            >
              {VIEW_LABELS[v]}
            </button>
          ))}
        </div>

        {/* Filters */}
        <select
          value={filters.disciplineId ?? ""}
          onChange={(e) => setFilters((f) => ({ ...f, disciplineId: e.target.value || null }))}
          className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-xs text-[var(--color-text)]"
        >
          <option value="">Todas las disciplinas</option>
          {disciplines.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>

        <select
          value={filters.instructorId ?? ""}
          onChange={(e) => setFilters((f) => ({ ...f, instructorId: e.target.value || null }))}
          className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-xs text-[var(--color-text)]"
        >
          <option value="">Todos los profesores</option>
          {instructors.map((inst) => (
            <option key={inst.id} value={inst.userId}>{inst.name || inst.email}</option>
          ))}
        </select>

        <select
          value={filters.mode}
          onChange={(e) => setFilters((f) => ({ ...f, mode: e.target.value as Filters["mode"] }))}
          className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-xs text-[var(--color-text)]"
        >
          <option value="all">Presencial + Online</option>
          <option value="physical">Solo presencial</option>
          <option value="online">Solo online</option>
        </select>

        {view === "list" && !selectionMode && (
          <button
            type="button"
            onClick={() => setSelectionMode(true)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-primary-light)]"
          >
            <CheckSquare className="h-3.5 w-3.5" aria-hidden />
            Seleccionar varias
          </button>
        )}
        {selectionMode && (
          <button
            type="button"
            onClick={exitSelection}
            className="ml-auto inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-tertiary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            Salir
          </button>
        )}
      </div>

      {/* Navigation */}
      {view !== "list" && (
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-primary-light)]"
          >
            ← Anterior
          </button>
          <div className="text-sm font-medium text-[var(--color-text)] capitalize">
            {getDateLabel()}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => navigate(0)}
              className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-primary-light)]"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-primary-light)]"
            >
              Siguiente →
            </button>
          </div>
        </div>
      )}

      {/* View content */}
      {loading ? (
        view === "list" ? (
          <ListSkeleton />
        ) : (
          <CalendarSkeleton view={view} />
        )
      ) : (
        <>
          {view === "week" && (
            <WeekCalendar
              classes={filteredClasses}
              events={events}
              holidayDates={holidayDates}
              calendarStartHour={calendarStartHour}
              calendarEndHour={calendarEndHour}
              currentDate={currentDate}
              weekStartDay={weekStartDay}
              loading={loading}
              onSlotClick={handleSlotClick}
            />
          )}
          {view === "day" && (
            <DayCalendar
              classes={filteredClasses}
              events={events}
              holidayDates={holidayDates}
              calendarStartHour={calendarStartHour}
              calendarEndHour={calendarEndHour}
              currentDate={currentDate}
              loading={loading}
              onSlotClick={handleSlotClick}
            />
          )}
          {view === "month" && (
            <MonthCalendar
              classes={filteredClasses}
              events={events}
              holidayDates={holidayDates}
              currentDate={currentDate}
              weekStartDay={weekStartDay}
              loading={loading}
              onDayClick={handleDayClick}
            />
          )}
          {view === "list" && (
            <ListCalendar
              classes={filteredClasses}
              events={events}
              loading={loading}
              selectionMode={selectionMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
            />
          )}
        </>
      )}

      {selectionMode && selectedCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center p-4 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] px-4 py-3 shadow-[var(--shadow-lg)] border border-[var(--color-border)]">
            <span className="text-sm text-[var(--color-text)]">
              {selectedCount} clase{selectedCount === 1 ? "" : "s"} seleccionada{selectedCount === 1 ? "" : "s"}
            </span>
            <button
              type="button"
              onClick={() => setShowCancelConfirm(true)}
              className="rounded-[var(--radius-md)] bg-[var(--color-error)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              Cancelar clases
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showCancelConfirm}
        variant="warning"
        title={`¿Cancelar ${selectedCount} clase${selectedCount === 1 ? "" : "s"}?`}
        description={`Las clases quedarán marcadas como canceladas y desaparecerán del calendario. ${selectedWithReservationsNote}`}
        confirmLabel="Sí, cancelarlas"
        onConfirm={confirmBatchCancel}
        onCancel={() => setShowCancelConfirm(false)}
      />
    </div>
  );
}
