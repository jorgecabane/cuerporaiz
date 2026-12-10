import Link from "next/link";
import { getPublicSiteBranding } from "@/lib/server/site-branding";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { centerRepository, userPlanRepository, planRepository } from "@/lib/adapters/db";
import { prisma } from "@/lib/adapters/db/prisma";
import { getTrialCta, listMyReservationsPaginated } from "@/lib/application/reserve-class";
import { getPendingTransfers } from "@/lib/application/pending-transfers";
import { PendingTransferBanner } from "@/components/panel/PendingTransferBanner";
import {
  ArrowRight,
  Banknote,
  Calendar,
  CreditCard,
  Sparkles,
  Users,
} from "lucide-react";
import { PanelHomeMisReservasTrigger } from "./PanelHomeMisReservasTrigger";
import { PanelHomeMisClasesTrigger } from "./PanelHomeMisClasesTrigger";
import { PanelHomeCalendar } from "./PanelHomeCalendar";
import { EmailVerificationBanner } from "@/components/panel/EmailVerificationBanner";
import type { ReservationDto } from "@/lib/dto/reservation-dto";
import type { Role } from "@/lib/domain/role";
import { isAdminRole, isInstructorRole, isStudentRole } from "@/lib/domain";
import { formatMinutesAsShortSpanish } from "@/lib/domain/center-policy";
import { getCenterTimezone } from "@/lib/datetime/center-timezone";
import { isPlanCurrent, pickShownPlan } from "@/lib/domain/user-plan";
import type { LucideIcon } from "lucide-react";
import { trialCtaCopy } from "@/lib/domain/trial-cta";

type QuickAccessItem =
  | { type: "link"; href: string; label: string; Icon: LucideIcon }
  | { type: "sheet-reservas"; cancelBeforeMinutes: number; cancelPolicyCopy?: string }
  | { type: "sheet-mis-clases" }
  | { type: "disabled"; label: string; Icon: LucideIcon };

function getQuickAccessItems(
  role: Role,
  cancelBeforeMinutes: number,
  cancelPolicyCopy?: string
): QuickAccessItem[] {
  if (isStudentRole(role)) {
    return [
      { type: "sheet-reservas", cancelBeforeMinutes, cancelPolicyCopy },
      { type: "link", href: "/panel/tienda", label: "Planes", Icon: CreditCard },
      { type: "link", href: "/panel/mis-pagos", label: "Mis pagos", Icon: Banknote },
    ];
  }
  if (isInstructorRole(role)) {
    return [
      { type: "sheet-mis-clases" },
      { type: "link", href: "/panel/tienda", label: "Planes", Icon: CreditCard },
      { type: "disabled", label: "Mis pagos", Icon: Banknote },
    ];
  }
  if (isAdminRole(role)) {
    return [
      { type: "link", href: "/panel/horarios", label: "Horarios", Icon: Calendar },
      { type: "link", href: "/panel/clientes", label: "Clientes", Icon: Users },
      { type: "link", href: "/panel/pagos", label: "Pagos", Icon: Banknote },
    ];
  }
  return [];
}

export async function generateMetadata() {
  const { centerName } = await getPublicSiteBranding();
  return {
    title: `Home | ${centerName}`,
    description: `Tu espacio en ${centerName}. Clases, reservas y planes.`,
  };
}

function isToday(iso: string | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  const today = new Date();
  return (
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  );
}

export default async function PanelPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/auth/login?callbackUrl=/panel");
  }
  const { user } = session;
  const centerId = user.centerId as string;
  const center = await centerRepository.findById(centerId);
  const trialCta = isStudentRole(user.role as Role) ? await getTrialCta(user.id, centerId) : null;
  const trialCopy = trialCta ? trialCtaCopy(trialCta) : null;

  const [activePlans, reservationsResult, pendingTransfers] = await Promise.all([
    userPlanRepository.findActiveByUserAndCenter(user.id, centerId),
    listMyReservationsPaginated(user.id, centerId, { page: 1, pageSize: 100 }),
    isAdminRole(user.role as Role)
      ? getPendingTransfers(centerId)
      : getPendingTransfers(centerId, user.id),
  ]);
  // Estado real: un plan guardado como ACTIVE puede estar vencido, sin clases o por comenzar.
  const tz = await getCenterTimezone(centerId);
  const shown = pickShownPlan(activePlans, new Date(), center?.planExpiringNoticeDays, tz);
  const planName = shown ? (await planRepository.findById(shown.plan.planId))?.name ?? null : null;
  const shortDate = (d: Date) =>
    d.toLocaleDateString("es-CL", { timeZone: tz, day: "numeric", month: "long" });
  const todayReservations: ReservationDto[] = (reservationsResult.items ?? []).filter(
    (r) => r.status === "CONFIRMED" && r.liveClass?.startsAt && isToday(r.liveClass.startsAt)
  );

  const hasActivePlan = Boolean(shown && isPlanCurrent(shown.status) && planName);

  const requireVerification = process.env.REQUIRE_EMAIL_VERIFICATION !== "false";
  let needsVerification = false;
  if (requireVerification) {
    const userAuth = await prisma.user.findUnique({
      where: { id: user.id },
      select: { emailVerifiedAt: true },
    });
    needsVerification = !userAuth?.emailVerifiedAt;
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-3xl flex-col px-1 pb-20 sm:px-0">
      {/* Header mínimo */}
      <header className="mb-3 sm:mb-4 shrink-0">
        <h1 className="font-display text-section text-[var(--color-primary)]">
          {user.name ? `Hola, ${user.name}` : "Home"}
        </h1>
        <p className="text-[var(--color-text-muted)] text-sm sm:text-base mt-0.5 truncate max-w-full">
          {user.name ? "Calendario y reservas" : "Calendario de clases"}
        </p>
      </header>

      {needsVerification && <EmailVerificationBanner />}

      <PendingTransferBanner
        count={pendingTransfers.count}
        oldestClaimedAt={pendingTransfers.oldestClaimedAt}
        variant={isAdminRole(user.role as Role) ? "admin" : "student"}
      />

      {/* Planes activos / resumen: antes del calendario, con margen superior */}
      {!isAdminRole(user.role as Role) && (
      <section
        className="mt-[18px] mb-4 shrink-0 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 shadow-[var(--shadow-sm)] sm:p-4"
        aria-labelledby="resumen-heading"
      >
        <h2 id="resumen-heading" className="sr-only">
          Tu resumen
        </h2>
        {hasActivePlan ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="flex items-center gap-1.5 text-[var(--color-text)]">
              <Sparkles className="h-4 w-4 text-[var(--color-secondary)] shrink-0" aria-hidden />
              <span className="font-medium text-[var(--color-primary)]">{planName}</span>
            </span>
            {shown?.status === "EXPIRING_SOON" && shown.plan.validUntil && (
              <span className="font-medium text-[var(--color-secondary-hover)]">
                Vence el {shortDate(shown.plan.validUntil)}
              </span>
            )}
            {todayReservations.length > 0 ? (
              <span className="text-[var(--color-text-muted)]">
                Hoy: {todayReservations.length} {todayReservations.length === 1 ? "reserva" : "reservas"}
              </span>
            ) : (
              <span className="text-[var(--color-text-muted)]">Hoy sin reservas</span>
            )}
            {trialCopy && (
              <Link
                href={trialCopy.href === "/panel" ? "/panel/reservas" : trialCopy.href}
                className="text-[var(--color-primary)] font-medium hover:underline cursor-pointer"
              >
                {trialCopy.short}
              </Link>
            )}
          </div>
        ) : trialCopy && (trialCta?.kind === "buy" || trialCta?.kind === "free") ? (
          // Recién llegado (sin planes ni reservas): lo primero que ve es su clase de prueba.
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <p className="font-medium text-[var(--color-text)]">{trialCopy.banner}</p>
              <p className="text-[var(--color-text-muted)]">
                {trialCta.kind === "buy"
                  ? "Para conocer el espacio y la práctica antes de elegir tu plan."
                  : "Elige una clase marcada como clase de prueba en el calendario."}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/panel/tienda"
                prefetch={false}
                className="text-sm font-medium text-[var(--color-primary)] hover:underline"
              >
                Ver planes
              </Link>
              {trialCta.kind === "buy" && (
                <Link
                  href={trialCopy.href}
                  prefetch={false}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-3 py-2 text-sm font-medium text-[var(--color-text-inverse)] transition-[background-color,transform] duration-150 ease-out hover:bg-[var(--color-primary-hover)] active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2"
                >
                  Comprar clase de prueba
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--color-text-muted)]">
              {shown && planName ? (
                <>
                  Tu plan <span className="font-medium text-[var(--color-text)]">{planName}</span>{" "}
                  {shown.status === "UPCOMING"
                    ? `empieza el ${shortDate(shown.plan.validFrom)}`
                    : shown.status === "EXPIRED" && shown.plan.validUntil
                      ? `venció el ${shortDate(shown.plan.validUntil)}`
                      : "se quedó sin clases"}
                </>
              ) : (
                "Sin plan activo"
              )}
            </p>
            <Link
              href="/panel/tienda"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-3 py-2 text-sm font-medium text-[var(--color-text-inverse)] transition-colors hover:bg-[var(--color-primary-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 cursor-pointer"
            >
              {shown && shown.status !== "UPCOMING" ? "Comprar otro plan" : "Ver planes"}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        )}
      </section>
      )}

      {/* Calendario: protagonista */}
      <section
        className="min-h-0 flex-1 py-[18px] pb-4 sm:pb-6"
        aria-labelledby="calendario-heading"
      >
        <h2
          id="calendario-heading"
          className="sr-only sm:not-sr-only font-display text-lg font-semibold text-[var(--color-primary)] mb-3 sm:mb-4"
        >
          Calendario
        </h2>
        <PanelHomeCalendar
          centerId={centerId}
          weekStartDay={center?.calendarWeekStartDay ?? 1}
          role={user.role}
          showClassRosterToStudents={center?.showClassRosterToStudents ?? false}
          trialCta={trialCta}
        />
      </section>

      {/* Accesos rápidos: fijos al fondo del viewport (siempre visibles al scroll) */}
      <section
        aria-labelledby="actions-heading"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--color-border)] bg-[var(--color-surface)]/95 py-3 backdrop-blur-sm"
      >
        <div className="mx-auto max-w-3xl px-2 sm:px-4">
          <h2 id="actions-heading" className="sr-only">
            Accesos rápidos
          </h2>
          <ul className="flex flex-wrap items-center justify-center gap-2 sm:gap-4">
          {getQuickAccessItems(
            user.role,
            center?.cancelBeforeMinutes ?? 720,
            center
              ? `Cancelación sin cargo si cancelas con al menos ${formatMinutesAsShortSpanish(center.cancelBeforeMinutes)} de anticipación`
              : undefined
          ).map((item) => {
            const baseClass =
              "flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 shadow-[var(--shadow-sm)] transition-[color,border-color,box-shadow,transform] duration-150 hover:border-[var(--color-primary)] hover:shadow-[var(--shadow-md)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2";
            if (item.type === "link") {
              const { href, label, Icon } = item;
              return (
                <li key={href}>
                  <Link href={href} prefetch={false} className={baseClass}>
                    <Icon className="h-5 w-5 shrink-0 text-[var(--color-primary)]" aria-hidden />
                    <span className="text-sm font-medium text-[var(--color-text)]">{label}</span>
                  </Link>
                </li>
              );
            }
            if (item.type === "sheet-reservas") {
              return (
                <li key="sheet-reservas">
                  <PanelHomeMisReservasTrigger
                    cancelBeforeMinutes={item.cancelBeforeMinutes}
                    cancelPolicyCopy={item.cancelPolicyCopy}
                  />
                </li>
              );
            }
            if (item.type === "sheet-mis-clases") {
              return (
                <li key="sheet-mis-clases">
                  <PanelHomeMisClasesTrigger />
                </li>
              );
            }
            if (item.type === "disabled") {
              const { label, Icon } = item;
              return (
                <li key="disabled-mis-pagos">
                  <div
                    className={`${baseClass} cursor-not-allowed opacity-60`}
                    aria-disabled="true"
                  >
                    <Icon className="h-5 w-5 shrink-0 text-[var(--color-text-muted)]" aria-hidden />
                    <span className="text-sm font-medium text-[var(--color-text-muted)]">{label}</span>
                  </div>
                </li>
              );
            }
            return null;
          })}
          </ul>
        </div>
      </section>
    </div>
  );
}
