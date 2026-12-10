"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import type { Role } from "@/lib/domain/role";
import { isAdminRole, isStudentRole } from "@/lib/domain";
import { toast } from "@/components/ui/Toast";
import type { LiveClassDto, ReservationDto, UserPlanOptionDto } from "@/lib/dto/reservation-dto";
import type { WaitlistEntryDto } from "@/lib/dto/waitlist-dto";
import type { ClassRosterEntryDto } from "@/lib/dto/class-roster-dto";
import {
  WeekNav,
  getWeekBounds,
  WeekDaySelector,
  groupClassesByDay,
  ClassCard,
} from "@/components/panel/reservas";
import { WaitlistPromoteDialog } from "@/components/panel/reservas/WaitlistPromoteDialog";
import { localYmdFromDate } from "@/lib/datetime/local-ymd";
import { CalendarHomeSkeleton } from "@/components/ui/PanelSkeletons";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatPriceOrFree } from "@/lib/domain/money";
import { trialCtaCopy, type TrialCta } from "@/lib/domain/trial-cta";

const RESERVATIONS_PAGE_SIZE = 50;

export interface ClassAttendanceDto {
  reservationId: string;
  userId: string;
  userName: string | null;
  userEmail: string;
  status: string;
  isTrial?: boolean;
}

interface PanelHomeCalendarProps {
  centerId: string;
  weekStartDay: number;
  role: Role;
  showClassRosterToStudents: boolean;
  /** Clase de prueba del alumno. "buy" = es pagada y aún no la compra: tocar una clase de prueba muestra el precio. */
  trialCta?: TrialCta | null;
}

export function PanelHomeCalendar({
  centerId,
  weekStartDay,
  role,
  showClassRosterToStudents,
  trialCta = null,
}: PanelHomeCalendarProps) {
  const [liveClasses, setLiveClasses] = useState<LiveClassDto[]>([]);
  const [staffClassesOnly, setStaffClassesOnly] = useState<LiveClassDto[]>([]);
  const [staffAttendeesByClass, setStaffAttendeesByClass] = useState<Record<string, ClassAttendanceDto[]>>({});
  const [rosterByClassId, setRosterByClassId] = useState<Record<string, ClassRosterEntryDto[]>>({});
  const [reservations, setReservations] = useState<ReservationDto[]>([]);
  const [weekEvents, setWeekEvents] = useState<Array<{ id: string; title: string; startsAt: string; endsAt: string; color: string | null; amountCents: number; currency: string; hasTicket: boolean; ticketQuantity: number }>>([]);
  const [weekAnchor, setWeekAnchor] = useState<Date>(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [planSelectionFor, setPlanSelectionFor] = useState<{
    liveClassId: string;
    plans: UserPlanOptionDto[];
  } | null>(null);
  const [students, setStudents] = useState<Array<{ id: string; name: string | null; email: string }>>([]);
  const [reserveForUserId, setReserveForUserId] = useState("");
  const [reserveForClassId, setReserveForClassId] = useState("");
  const [reserveForStudentLoading, setReserveForStudentLoading] = useState(false);
  const [cancelReservationLoadingId, setCancelReservationLoadingId] = useState<string | null>(null);
  const [cancelMyReservationLoadingId, setCancelMyReservationLoadingId] = useState<string | null>(null);
  const [planSelectionForStudent, setPlanSelectionForStudent] = useState<{
    userId: string;
    liveClassId: string;
    plans: UserPlanOptionDto[];
  } | null>(null);
  const [attendanceLoadingId, setAttendanceLoadingId] = useState<string | null>(null);
  const [trialConfirmFor, setTrialConfirmFor] = useState<string | null>(null);
  const [needsPlanMessage, setNeedsPlanMessage] = useState<string | null>(null);
  const [trialBuyOpen, setTrialBuyOpen] = useState(false);
  const trialBuy = trialCta?.kind === "buy" ? trialCtaCopy(trialCta) : null;
  const [myWaitlist, setMyWaitlist] = useState<WaitlistEntryDto[]>([]);
  const [joinWaitlistLoadingId, setJoinWaitlistLoadingId] = useState<string | null>(null);
  const [leaveWaitlistLoadingId, setLeaveWaitlistLoadingId] = useState<string | null>(null);
  const [promoteDialog, setPromoteDialog] = useState<
    | {
        entryId: string;
        liveClass: LiveClassDto;
        loading: boolean;
        spotTaken: boolean;
      }
    | null
  >(null);
  const searchParams = useSearchParams();
  const router = useRouter();

  const loadReservations = useCallback(async () => {
    const res = await fetch(`/api/reservations?page=1&pageSize=${RESERVATIONS_PAGE_SIZE}`);
    if (!res.ok) return;
    const data = await res.json();
    setReservations(Array.isArray(data.items) ? data.items : []);
  }, []);

  const loadMyWaitlist = useCallback(async () => {
    const res = await fetch("/api/waitlist/mine");
    if (!res.ok) return;
    const data = await res.json();
    setMyWaitlist(Array.isArray(data.entries) ? data.entries : []);
  }, []);

  const loadEventsForWeek = useCallback(async (anchor: Date) => {
    const { start, end } = getWeekBounds(anchor, weekStartDay);
    const res = await fetch(`/api/events?from=${start.toISOString()}&to=${end.toISOString()}`);
    if (!res.ok) return;
    const data = await res.json();
    setWeekEvents(Array.isArray(data) ? data : []);
  }, [weekStartDay]);

  const loadClassesForWeek = useCallback(
    async (anchor: Date) => {
      const { start, end } = getWeekBounds(anchor, weekStartDay);
      const res = await fetch(
        `/api/reservations/live-classes?from=${start.toISOString()}&to=${end.toISOString()}`
      );
      if (!res.ok) return;
      const data = await res.json();
      setLiveClasses(Array.isArray(data.items) ? data.items : []);
    },
    [weekStartDay]
  );

  const loadStaffClassesForWeek = useCallback(
    async (anchor: Date) => {
      const { start, end } = getWeekBounds(anchor, weekStartDay);
      const res = await fetch(
        `/api/panel/staff/calendar-classes?from=${start.toISOString()}&to=${end.toISOString()}`
      );
      if (!res.ok) {
        setStaffClassesOnly([]);
        setStaffAttendeesByClass({});
        return;
      }
      const data = await res.json();
      setStaffClassesOnly(Array.isArray(data.items) ? data.items : []);
      setStaffAttendeesByClass({});
    },
    [weekStartDay]
  );

  const loadStaffAttendeesForDay = useCallback(async (dayKey: string) => {
    const byDay = groupClassesByDay(staffClassesOnly);
    const classesOfDay = byDay.get(dayKey) ?? [];
    if (classesOfDay.length === 0) return;
    // Una sola llamada para todas las clases del día (antes: una por clase).
    const ids = classesOfDay.map((c) => c.id).join(",");
    const res = await fetch(`/api/admin/attendance?liveClassIds=${encodeURIComponent(ids)}`);
    const byClass: Record<string, ClassAttendanceDto[]> = res.ok ? await res.json() : {};
    setStaffAttendeesByClass((prev) => {
      const next = { ...prev };
      for (const c of classesOfDay) next[c.id] = Array.isArray(byClass[c.id]) ? byClass[c.id] : [];
      return next;
    });
  }, [staffClassesOnly]);

  const loadRosterForDay = useCallback(
    async (dayKey: string) => {
      const byDay = groupClassesByDay(liveClasses);
      const classesOfDay = byDay.get(dayKey) ?? [];
      if (classesOfDay.length === 0) return;
      // Una sola llamada para todas las clases del día (antes: una por clase).
      const ids = classesOfDay.map((c) => c.id).join(",");
      const res = await fetch(`/api/reservations/roster?liveClassIds=${encodeURIComponent(ids)}`);
      const byClass: Record<string, ClassRosterEntryDto[]> = res.ok ? await res.json() : {};
      setRosterByClassId((prev) => {
        const next = { ...prev };
        for (const c of classesOfDay) next[c.id] = Array.isArray(byClass[c.id]) ? byClass[c.id] : [];
        return next;
      });
    },
    [liveClasses]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isStudentRole(role)) {
        await Promise.all([
          loadReservations(),
          loadClassesForWeek(weekAnchor),
          loadEventsForWeek(weekAnchor),
          loadMyWaitlist(),
        ]);
      } else {
        await Promise.all([loadStaffClassesForWeek(weekAnchor), loadEventsForWeek(weekAnchor)]);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [role, loadReservations, loadClassesForWeek, loadStaffClassesForWeek, loadEventsForWeek, loadMyWaitlist, weekAnchor]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (isAdminRole(role) && reserveForClassId && students.length === 0) {
      fetch("/api/panel/staff/students")
        .then((r) => (r.ok ? r.json() : []))
        .then((list) => setStudents(Array.isArray(list) ? list : []))
        .catch(() => setStudents([]));
    }
  }, [role, reserveForClassId, students.length]);

  const handleWeekChange = useCallback(
    (start: Date) => {
      setWeekAnchor(start);
      loadEventsForWeek(start);
      if (isStudentRole(role)) {
        loadClassesForWeek(start);
      } else {
        loadStaffClassesForWeek(start);
      }
    },
    [role, loadClassesForWeek, loadStaffClassesForWeek, loadEventsForWeek]
  );

  const { start: weekStart } = useMemo(
    () => getWeekBounds(weekAnchor, weekStartDay),
    [weekAnchor, weekStartDay]
  );
  const weekDayKeys = useMemo(() => {
    const keys: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      keys.push(localYmdFromDate(d));
    }
    return keys;
  }, [weekStart]);

  const liveClassesByDay = useMemo(() => groupClassesByDay(liveClasses), [liveClasses]);
  const staffByDay = useMemo(() => groupClassesByDay(staffClassesOnly), [staffClassesOnly]);

  const classCountByDay = useMemo(() => {
    const count: Record<string, number> = {};
    if (isStudentRole(role)) {
      liveClassesByDay.forEach((_arr, key) => {
        count[key] = liveClassesByDay.get(key)?.length ?? 0;
      });
    } else {
      staffByDay.forEach((_arr, key) => {
        count[key] = staffByDay.get(key)?.length ?? 0;
      });
    }
    return count;
  }, [role, liveClassesByDay, staffByDay]);

  const effectiveSelectedDay = useMemo(() => {
    if (selectedDay && weekDayKeys.includes(selectedDay)) return selectedDay;
    const today = localYmdFromDate(new Date());
    if (weekDayKeys.includes(today)) return today;
    return weekDayKeys[0] ?? null;
  }, [selectedDay, weekDayKeys]);

  const classesForSelectedDay = useMemo(() => {
    if (isStudentRole(role)) {
      return liveClassesByDay.get(effectiveSelectedDay ?? "") ?? [];
    }
    const classes = staffByDay.get(effectiveSelectedDay ?? "") ?? [];
    return classes.map((c) => ({
      class: c,
      attendees: staffAttendeesByClass[c.id] ?? [],
    }));
  }, [role, effectiveSelectedDay, liveClassesByDay, staffByDay, staffAttendeesByClass]);

  useEffect(() => {
    if (!isStudentRole(role) && effectiveSelectedDay && staffClassesOnly.length > 0) {
      loadStaffAttendeesForDay(effectiveSelectedDay);
    }
  }, [role, effectiveSelectedDay, staffClassesOnly.length, loadStaffAttendeesForDay]);

  useEffect(() => {
    if (isStudentRole(role) && showClassRosterToStudents && effectiveSelectedDay && liveClasses.length > 0) {
      loadRosterForDay(effectiveSelectedDay);
    }
  }, [role, showClassRosterToStudents, effectiveSelectedDay, liveClasses.length, loadRosterForDay]);

  const myConfirmedLiveClassIds = useMemo(
    () =>
      new Set(
        reservations.filter((r) => r.status === "CONFIRMED").map((r) => r.liveClassId)
      ),
    [reservations]
  );

  const myReservationIdByLiveClassId = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of reservations) {
      if (r.status === "CONFIRMED") map.set(r.liveClassId, r.id);
    }
    return map;
  }, [reservations]);

  const myWaitlistByLiveClassId = useMemo(() => {
    const map = new Map<string, WaitlistEntryDto>();
    for (const e of myWaitlist) {
      if (e.kind === "class") map.set(e.itemId, e);
    }
    return map;
  }, [myWaitlist]);

  async function handleJoinWaitlist(liveClassId: string) {
    setJoinWaitlistLoadingId(liveClassId);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "class", itemId: liveClassId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message ?? "No se pudo unir a la lista de espera");
        return;
      }
      toast.success("Te avisaremos cuando se libere un cupo");
      await loadMyWaitlist();
    } finally {
      setJoinWaitlistLoadingId(null);
    }
  }

  async function handleLeaveWaitlist(entryId: string) {
    setLeaveWaitlistLoadingId(entryId);
    try {
      const res = await fetch(`/api/waitlist/${entryId}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Error al salir de la lista de espera");
        return;
      }
      toast("Saliste de la lista de espera");
      await loadMyWaitlist();
    } finally {
      setLeaveWaitlistLoadingId(null);
    }
  }

  // Detecta si el usuario aterrizó desde el correo de waitlist:
  // /panel/reservas?openClass=ID&fromWaitlist=1
  useEffect(() => {
    if (!isStudentRole(role)) return;
    const openClass = searchParams.get("openClass");
    const fromWaitlist = searchParams.get("fromWaitlist");
    if (!openClass || fromWaitlist !== "1") return;
    if (myWaitlist.length === 0) return;
    if (liveClasses.length === 0) return;
    const entry = myWaitlist.find(
      (e) => e.kind === "class" && e.itemId === openClass
    );
    const lc = liveClasses.find((c) => c.id === openClass);
    if (entry === undefined || lc === undefined) return;
    if (promoteDialog !== null) return; // ya abierto
    setPromoteDialog({
      entryId: entry.id,
      liveClass: lc,
      loading: false,
      spotTaken: false,
    });
  }, [role, searchParams, myWaitlist, liveClasses, promoteDialog]);

  async function handlePromoteConfirm() {
    if (promoteDialog === null) return;
    setPromoteDialog({ ...promoteDialog, loading: true });
    try {
      const res = await fetch(
        `/api/waitlist/${promoteDialog.entryId}/promote`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "SPOT_TAKEN") {
          setPromoteDialog((p) => (p ? { ...p, loading: false, spotTaken: true } : p));
          return;
        }
        toast.error(data.message ?? "Error al confirmar");
        setPromoteDialog((p) => (p ? { ...p, loading: false } : p));
        return;
      }
      toast.success("¡Reserva confirmada!");
      setPromoteDialog(null);
      // Limpia query params
      router.replace("/panel");
      await Promise.all([
        loadReservations(),
        loadClassesForWeek(weekAnchor),
        loadMyWaitlist(),
      ]);
    } catch {
      toast.error("Error al confirmar");
      setPromoteDialog((p) => (p ? { ...p, loading: false } : p));
    }
  }

  function handlePromoteClose() {
    setPromoteDialog(null);
    // Limpia query params para no re-abrir al volver
    router.replace("/panel");
  }

  async function handleCancelMyReservation(reservationId: string) {
    setCancelMyReservationLoadingId(reservationId);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/cancel`, {
        method: "PATCH",
      });
      if (res.ok) {
        toast("Reserva cancelada");
        await loadReservations();
        await loadClassesForWeek(weekAnchor);
      } else {
        toast.error("Error al cancelar la reserva");
      }
    } finally {
      setCancelMyReservationLoadingId(null);
    }
  }

  async function handleReserve(liveClassId: string, userPlanId?: string) {
    // El listing del calendario ya oculta `acceptsTrialReservations` para
    // usuarios que no deben ver el flujo de prueba (con plan, legacy, o trial
    // ya usado), por lo que llegar acá con acceptsTrialReservations=true
    // significa "el usuario no tiene plan y debería quemar su clase de
    // prueba" → pedir confirmación.
    if (!userPlanId && isStudentRole(role)) {
      const target = liveClasses.find((c) => c.id === liveClassId);
      if (target?.acceptsTrialReservations) {
        // Prueba pagada y aún no comprada: mostrar el precio de una, sin el paso "¿reservar?".
        if (trialBuy) setTrialBuyOpen(true);
        else setTrialConfirmFor(liveClassId);
        return;
      }
    }
    await doReserve(liveClassId, userPlanId);
  }

  async function doReserve(liveClassId: string, userPlanId?: string) {
    setActionLoading(liveClassId);
    setPlanSelectionFor(null);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liveClassId, ...(userPlanId && { userPlanId }) }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (
          res.status === 422 &&
          data.code === "PLAN_SELECTION_REQUIRED" &&
          Array.isArray(data.plans) &&
          data.plans.length > 0
        ) {
          setPlanSelectionFor({ liveClassId, plans: data.plans });
          return;
        }
        // NO_ACTIVE_PLAN: usuario sin plan reservando cualquier clase.
        // TRIAL_NOT_AVAILABLE / TRIAL_ALREADY_USED: el server solo devuelve
        // estos códigos cuando el usuario tampoco tiene plan (ver
        // reserveClassUseCase), así que el remedio para los tres es comprar
        // un plan.
        if (
          data.code === "NO_ACTIVE_PLAN" ||
          data.code === "TRIAL_NOT_AVAILABLE" ||
          data.code === "TRIAL_ALREADY_USED"
        ) {
          // Si el plan venció o se quedó sin clases, el servidor lo explica en el mensaje.
          setNeedsPlanMessage(
            data.code === "NO_ACTIVE_PLAN" && data.message
              ? `${data.message} ¿Vamos a la tienda?`
              : "Para agendar clases necesitas tener un plan activo. ¿Vamos a la tienda?"
          );
          return;
        }
        toast.error(data.message ?? "Error al reservar");
        return;
      }
      toast.success("Reserva confirmada");
      await loadReservations();
      await loadClassesForWeek(weekAnchor);
      if (showClassRosterToStudents && effectiveSelectedDay) {
        await loadRosterForDay(effectiveSelectedDay);
      }
    } finally {
      setActionLoading(null);
    }
  }

  async function handleReserveForStudent(
    userId: string,
    liveClassId: string,
    userPlanId?: string
  ) {
    setReserveForStudentLoading(true);
    setPlanSelectionForStudent(null);
    try {
      const res = await fetch("/api/admin/reserve-for-student", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, liveClassId, userPlanId }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (
          res.status === 422 &&
          data.code === "PLAN_SELECTION_REQUIRED" &&
          Array.isArray(data.plans) &&
          data.plans.length > 0
        ) {
          setPlanSelectionForStudent({ userId, liveClassId, plans: data.plans });
          setReserveForStudentLoading(false);
          return;
        }
        toast.error(data.message ?? "Error al reservar estudiante");
        setReserveForStudentLoading(false);
        return;
      }
      toast.success("Estudiante reservado");
      setReserveForUserId("");
      setReserveForClassId("");
      await loadStaffClassesForWeek(weekAnchor);
    } finally {
      setReserveForStudentLoading(false);
    }
  }

  async function handleCancelReservationForUser(reservationId: string) {
    setCancelReservationLoadingId(reservationId);
    try {
      const res = await fetch(`/api/admin/reservations/${reservationId}/cancel`, {
        method: "PATCH",
      });
      if (res.ok) {
        toast("Reserva cancelada");
        await loadStaffClassesForWeek(weekAnchor);
      } else {
        toast.error("Error al cancelar");
      }
    } finally {
      setCancelReservationLoadingId(null);
    }
  }

  async function handleMarkAttendance(
    reservationId: string,
    status: "ATTENDED" | "NO_SHOW"
  ) {
    setAttendanceLoadingId(reservationId);
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId, status }),
      });
      if (res.ok) {
        toast.success(status === "ATTENDED" ? "Asistencia marcada" : "Inasistencia registrada");
        await loadStaffClassesForWeek(weekAnchor);
      } else {
        toast.error("Error al marcar asistencia");
      }
    } finally {
      setAttendanceLoadingId(null);
    }
  }

  const isStudent = isStudentRole(role);

  const eventsForSelectedDay = useMemo(() => {
    if (!effectiveSelectedDay) return [];
    return weekEvents.filter((ev) => {
      const dayStart = new Date(effectiveSelectedDay + "T00:00:00");
      const dayEnd = new Date(effectiveSelectedDay + "T23:59:59");
      const s = new Date(ev.startsAt);
      const e = new Date(ev.endsAt);
      return s <= dayEnd && e >= dayStart;
    });
  }, [weekEvents, effectiveSelectedDay]);

  if (loading && liveClasses.length === 0 && staffClassesOnly.length === 0) {
    return <CalendarHomeSkeleton />;
  }

  return (
    <div className="space-y-4">
      <ConfirmDialog
        open={trialConfirmFor !== null}
        title="¿Reservar tu clase de prueba?"
        description="La clase de prueba es única por centro: solo puedes usarla una vez. Si cancelas a tiempo, vuelve a quedar disponible."
        confirmLabel="Reservar clase de prueba"
        cancelLabel="Cancelar"
        variant="warning"
        loading={actionLoading !== null}
        onConfirm={async () => {
          const id = trialConfirmFor;
          setTrialConfirmFor(null);
          if (id) await doReserve(id);
        }}
        onCancel={() => setTrialConfirmFor(null)}
      />
      {trialBuy && (
        <ConfirmDialog
          open={trialBuyOpen}
          title={trialBuy.banner.replace(/\.$/, "")}
          description="Cómprala y después la reservas en una clase marcada como clase de prueba. Tienes 30 días para usarla."
          confirmLabel="Comprar clase de prueba"
          cancelLabel="Cancelar"
          variant="neutral"
          onConfirm={() => {
            setTrialBuyOpen(false);
            router.push(trialBuy.href);
          }}
          onCancel={() => setTrialBuyOpen(false)}
        />
      )}
      <ConfirmDialog
        open={needsPlanMessage !== null}
        title="Necesitas un plan para reservar"
        description={needsPlanMessage ?? ""}
        confirmLabel="Ver planes"
        cancelLabel="Cancelar"
        variant="warning"
        onConfirm={() => {
          setNeedsPlanMessage(null);
          router.push("/panel/tienda");
        }}
        onCancel={() => setNeedsPlanMessage(null)}
      />
      <WeekNav
        weekAnchor={weekAnchor}
        weekStartDay={weekStartDay}
        onWeekChange={handleWeekChange}
        allowPastWeeks={true}
        className="mb-2"
      />
      <WeekDaySelector
        weekAnchor={weekAnchor}
        weekStartDay={weekStartDay}
        selectedDate={effectiveSelectedDay}
        onSelectDay={setSelectedDay}
        classCountByDay={classCountByDay}
        className="mb-4"
      />

      {planSelectionFor && (
        <div
          className="mb-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
          role="dialog"
          aria-labelledby="plan-selection-title"
        >
          <h3 id="plan-selection-title" className="font-medium text-[var(--color-text)] mb-2">
            Elige con qué plan reservar
          </h3>
          <ul className="space-y-2 mb-3">
            {planSelectionFor.plans.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    handleReserve(planSelectionFor.liveClassId, p.id);
                    setPlanSelectionFor(null);
                  }}
                  disabled={actionLoading !== null}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-left text-sm hover:bg-[var(--color-border)]/30 cursor-pointer disabled:opacity-50"
                >
                  {p.planName ?? "Plan"} ·{" "}
                  {p.classesTotal != null
                    ? `${p.classesUsed}/${p.classesTotal} clases`
                    : "Ilimitado"}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setPlanSelectionFor(null)}
            className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {planSelectionForStudent && (
        <div
          className="mb-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
          role="dialog"
          aria-labelledby="plan-selection-student-title"
        >
          <h3 id="plan-selection-student-title" className="font-medium text-[var(--color-text)] mb-2">
            Elige con qué plan reservar para el estudiante
          </h3>
          <ul className="space-y-2 mb-3">
            {planSelectionForStudent.plans.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    handleReserveForStudent(
                      planSelectionForStudent.userId,
                      planSelectionForStudent.liveClassId,
                      p.id
                    );
                    setPlanSelectionForStudent(null);
                  }}
                  disabled={reserveForStudentLoading}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-left text-sm hover:bg-[var(--color-border)]/30 cursor-pointer disabled:opacity-50"
                >
                  {p.planName ?? "Plan"}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setPlanSelectionForStudent(null)}
            className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Events for selected day */}
      {eventsForSelectedDay.length > 0 && (
        <div className="space-y-2">
          {eventsForSelectedDay.map((ev) => (
            <a
              key={ev.id}
              href={`/panel/eventos/${ev.id}`}
              className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 hover:bg-[var(--color-primary-light)]/20 transition-colors"
            >
              <div
                className="mt-0.5 h-3 w-3 rounded-full shrink-0"
                style={{ backgroundColor: ev.color ?? "var(--color-secondary)" }}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[var(--color-text)] truncate">
                  {ev.title}
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {formatPriceOrFree(ev.amountCents, ev.currency)}
                </p>
              </div>
              {ev.hasTicket && (
                <span className="shrink-0 rounded-full bg-[var(--color-primary-light)] px-2 py-0.5 text-xs font-medium text-[var(--color-primary)]">
                  {ev.ticketQuantity > 1
                    ? `Ya inscrito · ${ev.ticketQuantity} cupos`
                    : "Ya inscrito"}
                </span>
              )}
            </a>
          ))}
        </div>
      )}

      <div key={weekAnchor.toISOString()} className="animate-fade-in">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="h-5 w-32 rounded bg-[var(--color-border)]/40 animate-pulse" />
                  <div className="h-5 w-16 rounded-full bg-[var(--color-border)]/40 animate-pulse" />
                </div>
                <div className="h-4 w-48 rounded bg-[var(--color-border)]/40 animate-pulse" />
                <div className="flex items-center gap-3">
                  <div className="h-4 w-20 rounded bg-[var(--color-border)]/40 animate-pulse" />
                  <div className="h-4 w-24 rounded bg-[var(--color-border)]/40 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : classesForSelectedDay.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 animate-fade-in">
            <p className="text-sm text-[var(--color-text-muted)]">
              No hay clases este día.
            </p>
          </div>
        ) : isStudent ? (
          <ul className="space-y-3">
            {(classesForSelectedDay as LiveClassDto[]).map((c) => {
              const wl = myWaitlistByLiveClassId.get(c.id);
              return (
                <ClassCard
                  key={c.id}
                  class={c}
                  isPast={new Date(c.startsAt) < new Date()}
                  alreadyReserved={myConfirmedLiveClassIds.has(c.id)}
                  myReservationId={myReservationIdByLiveClassId.get(c.id) ?? null}
                  onReserve={handleReserve}
                  onCancelMyReservation={handleCancelMyReservation}
                  cancelMyReservationLoadingId={cancelMyReservationLoadingId}
                  actionLoadingId={actionLoading}
                  waitlistEntryId={wl?.id ?? null}
                  waitlistPosition={wl?.position}
                  onJoinWaitlist={handleJoinWaitlist}
                  onLeaveWaitlist={handleLeaveWaitlist}
                  joinWaitlistLoadingId={joinWaitlistLoadingId}
                  leaveWaitlistLoadingId={leaveWaitlistLoadingId}
                  showRoster={showClassRosterToStudents}
                  roster={rosterByClassId[c.id] ?? []}
                />
              );
            })}
          </ul>
        ) : (
          <ul className="space-y-3">
            {(classesForSelectedDay as Array<{ class: LiveClassDto; attendees: ClassAttendanceDto[] }>).map(
              ({ class: c, attendees }) => (
                <ClassCard
                  key={c.id}
                  class={c}
                  isPast={new Date(c.startsAt) < new Date()}
                  attendees={attendees}
                  onMarkAttendance={handleMarkAttendance}
                  attendanceLoadingId={attendanceLoadingId}
                  isAdmin={isAdminRole(role)}
                  onCancelReservation={
                    isAdminRole(role) ? handleCancelReservationForUser : undefined
                  }
                  cancelReservationLoadingId={cancelReservationLoadingId}
                  onReserveForStudent={
                    isAdminRole(role) ? (id) => setReserveForClassId(id) : undefined
                  }
                  reserveForStudentLoading={reserveForStudentLoading}
                  studentsForPicker={isAdminRole(role) ? students : undefined}
                  reserveForClassId={reserveForClassId || null}
                  reserveForUserId={reserveForUserId}
                  setReserveForUserId={setReserveForUserId}
                  onReserveForStudentSubmit={handleReserveForStudent}
                  onCloseReserveForStudent={() => {
                    setReserveForClassId("");
                    setReserveForUserId("");
                  }}
                />
              )
            )}
          </ul>
        )}
      </div>

      {promoteDialog !== null && (
        <WaitlistPromoteDialog
          open
          onClose={handlePromoteClose}
          onConfirm={handlePromoteConfirm}
          loading={promoteDialog.loading}
          spotTaken={promoteDialog.spotTaken}
          className={promoteDialog.liveClass.title}
          startsAt={promoteDialog.liveClass.startsAt}
          durationMinutes={promoteDialog.liveClass.durationMinutes}
        />
      )}
    </div>
  );
}
