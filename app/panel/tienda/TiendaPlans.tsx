"use client";

import { useEffect, useRef, useState } from "react";
import { ComprarPlanButton } from "@/app/planes/ComprarPlanButton";
import SuscribirmeButton from "@/app/planes/SuscribirmeButton";
import { formatMoney } from "@/lib/domain/money";
import Link from "next/link";
import {
  groupStorePlans,
  monthlyEquivalent,
  PERIOD_LABELS,
  PERIOD_VALIDITY,
  pricePerClass,
} from "@/lib/domain/store-plans";

/* ─── Types ──────────────────────────────────────────────────────────────── */

export type SerializedPlan = {
  id: string;
  name: string;
  description: string | null;
  amountCents: number;
  currency: string;
  type: "LIVE" | "ON_DEMAND" | "MEMBERSHIP_ON_DEMAND";
  validityDays: number | null;
  validityPeriod: string | null;
  billingMode: "ONE_TIME" | "RECURRING" | "BOTH" | null;
  recurringDiscountPercent: number | null;
  maxReservations: number | null;
  maxReservationsPerDay: number | null;
  maxReservationsPerWeek: number | null;
  maxReservationsPerMonth: number | null;
  isPopular: boolean;
  /** Packs de biblioteca: qué incluye (ej. "3 clases de Yoga + 1 clase de Meditaciones"). */
  packContents: string | null;
};

/* ─── Constants ──────────────────────────────────────────────────────────── */

type TypeLabels = Record<SerializedPlan["type"], string>;

function typeLabels(liveLabel: string): TypeLabels {
  return { LIVE: liveLabel, ON_DEMAND: "Biblioteca virtual", MEMBERSHIP_ON_DEMAND: "Membresía" };
}

const TYPE_ORDER: SerializedPlan["type"][] = ["LIVE", "ON_DEMAND", "MEMBERSHIP_ON_DEMAND"];

/* ─── Helpers ────────────────────────────────────────────────────────────── */

function recurringPrice(plan: SerializedPlan): number {
  const discount = plan.recurringDiscountPercent ?? 0;
  if (discount <= 0) return plan.amountCents;
  return Math.round(plan.amountCents * (1 - discount / 100));
}

/* ─── Filter Chips ───────────────────────────────────────────────────────── */

function FilterChips({
  types,
  labels,
  activeTypes,
  onToggle,
}: {
  types: SerializedPlan["type"][];
  labels: TypeLabels;
  activeTypes: Set<SerializedPlan["type"]>;
  onToggle: (type: SerializedPlan["type"]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Filtrar por tipo">
      {types.map((type) => {
        const isActive = activeTypes.has(type);
        return (
          <button
            key={type}
            type="button"
            aria-pressed={isActive}
            onClick={() => onToggle(type)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-[color,background-color,border-color] duration-150 ${
              isActive
                ? "bg-[var(--color-primary)] text-white"
                : "bg-[var(--color-surface)] text-[var(--color-text-muted)] border border-[var(--color-border)] hover:border-[var(--color-primary)] hover:text-[var(--color-text)]"
            }`}
          >
            {labels[type]}
          </button>
        );
      })}
    </div>
  );
}

/* ─── Plan Card ──────────────────────────────────────────────────────────── */

/** "Equivale a $75.000/mes" y "$6.250 por clase", calculados del precio. */
function PriceNotes({ plan }: { plan: SerializedPlan }) {
  const perMonth = monthlyEquivalent(plan);
  const perClass = pricePerClass(plan);
  if (perMonth == null && perClass == null) return null;
  return (
    <div className="mt-1 space-y-0.5 text-sm text-[var(--color-text-muted)]">
      {perMonth != null && <p>Equivale a {formatMoney(perMonth, plan.currency)} al mes</p>}
      {perClass != null && <p>{formatMoney(perClass, plan.currency)} por clase</p>}
    </div>
  );
}

function planFeatures(plan: SerializedPlan, showMonthly: boolean): string[] {
  const isLibrary = plan.type !== "LIVE";
  const features: string[] = [];
  if (isLibrary) {
    features.push(plan.packContents ?? "Acceso a toda la biblioteca");
  } else {
    if (plan.maxReservations === 1) {
      features.push("1 clase");
      return features;
    }
    features.push(plan.maxReservations != null ? `Máx. ${plan.maxReservations} clases` : "Clases ilimitadas");
    if (plan.maxReservationsPerDay != null) features.push(`Máx. ${plan.maxReservationsPerDay} por día`);
    if (plan.maxReservationsPerWeek != null) features.push(`Máx. ${plan.maxReservationsPerWeek} por semana`);
    if (plan.maxReservationsPerMonth != null) features.push(`Máx. ${plan.maxReservationsPerMonth} por mes`);
  }
  if (showMonthly) {
    features.push("Se renueva automáticamente");
  } else if (!isLibrary && plan.validityPeriod != null && PERIOD_VALIDITY[plan.validityPeriod]) {
    features.push(PERIOD_VALIDITY[plan.validityPeriod]);
  } else if (plan.validityDays != null) {
    features.push(`Válido ${plan.validityDays} días`);
  } else if (isLibrary && plan.validityPeriod == null) {
    features.push("Tuyas para siempre, sin vencimiento");
  }
  return features;
}

function PlanCard({
  plan,
  typeLabel,
  isPopular,
  highlighted,
  buyHref,
}: {
  plan: SerializedPlan;
  typeLabel: string;
  isPopular: boolean;
  highlighted: boolean;
  buyHref?: string;
}) {
  const cardRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (highlighted) cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);
  const canBoth = plan.billingMode === "BOTH";
  const canOneTime = plan.billingMode === "ONE_TIME" || canBoth;
  const canRecurring = plan.billingMode === "RECURRING" || canBoth;
  const hasDiscount = (plan.recurringDiscountPercent ?? 0) > 0;
  const recPrice = recurringPrice(plan);

  // Per-card billing state (only for BOTH plans)
  const [cardBilling, setCardBilling] = useState<"one-time" | "monthly">("one-time");
  const showMonthly = canBoth ? cardBilling === "monthly" : canRecurring;
  const activePrice = showMonthly ? recPrice : plan.amountCents;
  const priceSuffix = showMonthly ? "/mes" : "pago único";

  const features = planFeatures(plan, showMonthly);

  return (
    <li
      ref={cardRef}
      className={`rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-5 sm:p-6 flex flex-col gap-4 ${
        highlighted ? "ring-2 ring-[var(--color-secondary)] ring-offset-2 " : ""
      }${
        isPopular
          ? "border-2 border-[var(--color-primary)] shadow-[var(--shadow-md)]"
          : "border border-[var(--color-border)]"
      }`}
    >
      {/* Badges */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--color-primary)] px-2.5 py-0.5 text-[11px] font-medium text-white uppercase tracking-wide">
          {typeLabel}
        </span>
        {isPopular && (
          <span className="rounded-full bg-[var(--color-secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-white uppercase tracking-wide">
            Popular
          </span>
        )}
      </div>

      {/* Name + description */}
      <div>
        <h3 className="text-xl font-semibold text-[var(--color-primary)]">{plan.name}</h3>
        {plan.description && (
          <p className="text-sm text-[var(--color-text-muted)] mt-1">{plan.description}</p>
        )}
      </div>

      {/* Per-card billing toggle (only for BOTH plans) */}
      {canBoth && (
        <div className="inline-flex rounded-[var(--radius-md)] bg-[var(--color-tertiary)] p-1 self-start">
          <button
            type="button"
            onClick={() => setCardBilling("one-time")}
            className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-medium transition-[color,background-color] duration-150 ${
              cardBilling === "one-time"
                ? "bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-sm)]"
                : "text-[var(--color-text-muted)]"
            }`}
          >
            {formatMoney(plan.amountCents, plan.currency)}
          </button>
          <button
            type="button"
            onClick={() => setCardBilling("monthly")}
            className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-medium transition-[color,background-color] duration-150 flex items-center gap-1 ${
              cardBilling === "monthly"
                ? "bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-sm)]"
                : "text-[var(--color-text-muted)]"
            }`}
          >
            {formatMoney(recPrice, plan.currency)}/m
            {hasDiscount && (
              <span className="text-[var(--color-secondary)] text-[10px] font-semibold">
                -{plan.recurringDiscountPercent}%
              </span>
            )}
          </button>
        </div>
      )}

      {/* Price (for non-BOTH plans, or as active display) */}
      {!canBoth && (
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-bold text-[var(--color-primary)]">
              {formatMoney(activePrice, plan.currency)}
            </span>
            <span className="text-sm text-[var(--color-text-muted)]">{priceSuffix}</span>
          </div>
          {!showMonthly && <PriceNotes plan={plan} />}
        </div>
      )}

      {/* Features */}
      {features.length > 0 && (
        <div className="rounded-[var(--radius-md)] bg-[var(--color-tertiary)] px-4 py-3 space-y-1.5">
          {features.map((f) => (
            <div key={f} className="flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
              <span className="text-[var(--color-primary)]">✓</span>
              {f}
            </div>
          ))}
        </div>
      )}

      {/* CTA */}
      <div className="mt-auto pt-2">
        {buyHref ? (
          <Link
            href={buyHref}
            className="flex w-full items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary)] px-4 py-2.5 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-out hover:bg-[var(--color-primary-hover)] active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          >
            Comprar
          </Link>
        ) : showMonthly ? (
          <SuscribirmeButton
            planId={plan.id}
            recurringDiscountPercent={plan.recurringDiscountPercent ?? undefined}
          />
        ) : (
          <ComprarPlanButton planId={plan.id} planName={plan.name} className="w-full" />
        )}
      </div>
    </li>
  );
}

/** 2 columnas en la tienda; 3 cuando el contenedor es ancho (/horarios). */
const GRID = "grid gap-4 @lg:grid-cols-2 @5xl:grid-cols-3";

/* ─── Period Switch ─────────────────────────────────────────────────────── */

function PeriodSwitch({
  periods,
  active,
  onChange,
}: {
  periods: string[];
  active: string;
  onChange: (period: string) => void;
}) {
  return (
    <div
      className="inline-flex rounded-[var(--radius-md)] bg-[var(--color-tertiary)] p-1 mb-6"
      role="group"
      aria-label="Duración del plan"
    >
      {periods.map((period) => (
        <button
          key={period}
          type="button"
          aria-pressed={period === active}
          onClick={() => onChange(period)}
          className={`rounded-[var(--radius-sm)] px-4 py-2 text-sm font-medium transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
            period === active
              ? "bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-sm)]"
              : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          }`}
        >
          {PERIOD_LABELS[period] ?? period}
        </button>
      ))}
    </div>
  );
}

/* ─── Main Component ─────────────────────────────────────────────────────── */

export function TiendaPlans({
  plans,
  liveLabel,
  highlightPlanId = null,
  buyHrefPrefix,
}: {
  plans: SerializedPlan[];
  liveLabel: string;
  highlightPlanId?: string | null;
  /** Página pública: "Comprar" es un link a `${buyHrefPrefix}${plan.id}` (tienda, pasa por login). */
  buyHrefPrefix?: string;
}) {
  const labels = typeLabels(liveLabel);
  const highlightedPlan = plans.find((p) => p.id === highlightPlanId) ?? null;
  // Determine which types exist
  const availableTypes = TYPE_ORDER.filter((type) =>
    plans.some((p) => p.type === type)
  );

  // All types active by default
  const [activeTypes, setActiveTypes] = useState<Set<SerializedPlan["type"]>>(
    () => new Set(highlightedPlan ? [highlightedPlan.type] : availableTypes)
  );

  const toggleType = (type: SerializedPlan["type"]) => {
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        // Don't allow deselecting all
        if (next.size <= 1) return prev;
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  // Filter plans by active types, then split by period + "Sin compromiso" (1 clase)
  const groups = groupStorePlans(plans.filter((p) => activeTypes.has(p.type)));
  const [period, setPeriod] = useState<string | null>(() => highlightedPlan?.validityPeriod ?? null);
  const activePeriod = period && groups.periods.includes(period) ? period : (groups.periods[0] ?? "");
  const gridPlans = groups.forPeriod(activePeriod);

  // Popular plan: configurado manualmente por el admin en PlanForm.
  const popularPlanId = plans.find((p) => p.isPopular)?.id ?? null;

  const renderCard = (plan: SerializedPlan) => (
    <PlanCard
      key={plan.id}
      plan={plan}
      typeLabel={labels[plan.type]}
      isPopular={plan.id === popularPlanId}
      highlighted={plan.id === highlightPlanId}
      buyHref={buyHrefPrefix ? `${buyHrefPrefix}${plan.id}` : undefined}
    />
  );

  return (
    <div className="@container">
      {/* Filter chips (only show if more than 1 type) */}
      {availableTypes.length > 1 && (
        <FilterChips
          types={availableTypes}
          labels={labels}
          activeTypes={activeTypes}
          onToggle={toggleType}
        />
      )}

      {groups.periods.length > 1 && (
        <PeriodSwitch periods={groups.periods} active={activePeriod} onChange={setPeriod} />
      )}

      {/* Plan cards grid */}
      {gridPlans.length > 0 && <ul className={GRID}>{gridPlans.map(renderCard)}</ul>}

      {groups.single.length > 0 && (
        <section aria-labelledby="sin-compromiso-heading" className="mt-10">
          <h3
            id="sin-compromiso-heading"
            className="font-display text-2xl font-semibold text-[var(--color-primary)] mb-4"
          >
            Sin compromiso
          </h3>
          <ul className={GRID}>{groups.single.map(renderCard)}</ul>
        </section>
      )}
    </div>
  );
}
