"use client";

import { useTransition, useState } from "react";
import { createPlan, updatePlan } from "./actions";
import { Button } from "@/components/ui/Button";
import { QuotaEditor } from "@/components/panel/on-demand/QuotaEditor";
import type { OnDemandCategory } from "@/lib/domain/on-demand";
import type { Plan } from "@/lib/ports";

type PlanType = "LIVE" | "ON_DEMAND" | "MEMBERSHIP_ON_DEMAND";
type BillingMode = "ONE_TIME" | "RECURRING" | "BOTH";
type ValidityPeriod = "MONTHLY" | "QUARTERLY" | "QUADRIMESTRAL" | "SEMESTER" | "ANNUAL";
type ValidityKind = "days" | "period";
type UsesLimit = "unlimited" | "limited";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseOptionalInt(v: FormDataEntryValue | null): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

function parseOptionalEnum<T extends string>(v: FormDataEntryValue | null, allowed: T[]): T | null {
  const s = (v as string)?.trim();
  return s && allowed.includes(s as T) ? (s as T) : null;
}

const PERIOD_OPTIONS: { value: ValidityPeriod; label: string }[] = [
  { value: "MONTHLY", label: "Mensual" },
  { value: "QUARTERLY", label: "Trimestral" },
  { value: "QUADRIMESTRAL", label: "Cuatrimestral" },
  { value: "SEMESTER", label: "Semestral" },
  { value: "ANNUAL", label: "Anual" },
];

const PERIOD_LABEL_SINGULAR: Record<ValidityPeriod, string> = {
  MONTHLY: "mes",
  QUARTERLY: "trimestre",
  QUADRIMESTRAL: "cuatrimestre",
  SEMESTER: "semestre",
  ANNUAL: "año",
};

const TYPE_OPTIONS: { value: PlanType; label: string; hint: string }[] = [
  { value: "LIVE", label: "En vivo", hint: "Con profe en vivo (presencial o por Zoom/Meet)." },
  { value: "ON_DEMAND", label: "Biblioteca virtual", hint: "Clases grabadas a desbloquear." },
  { value: "MEMBERSHIP_ON_DEMAND", label: "Membresía biblioteca virtual", hint: "Acceso a la biblioteca virtual." },
];

type PlanFormProps =
  | {
      mode: "create";
      liveLabel: string;
      slugError?: boolean;
      categories?: OnDemandCategory[];
      initialQuotas?: never;
      plan?: never;
    }
  | {
      mode: "edit";
      liveLabel: string;
      plan: Plan;
      slugError?: boolean;
      categories?: OnDemandCategory[];
      initialQuotas?: { categoryId: string; maxLessons: number }[];
    };

export function PlanForm({ mode, plan, liveLabel, slugError, categories = [], initialQuotas = [] }: PlanFormProps) {
  const typeOptions = TYPE_OPTIONS.map((o) => (o.value === "LIVE" ? { ...o, label: liveLabel } : o));
  const [isPending, startTransition] = useTransition();

  // Create-only state for auto-slug
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  // Shared state (initialized from plan in edit mode)
  const [validityKind, setValidityKind] = useState<ValidityKind | "">(
    mode === "edit"
      ? plan.validityDays != null ? "days" : plan.validityPeriod != null ? "period" : ""
      : ""
  );
  const [validityDaysInput, setValidityDaysInput] = useState(
    mode === "edit" ? String(plan.validityDays ?? "") : ""
  );
  const [validityPeriodInput, setValidityPeriodInput] = useState<ValidityPeriod | "">(
    mode === "edit" ? (plan.validityPeriod as ValidityPeriod) ?? "" : ""
  );
  const [planType, setPlanType] = useState<PlanType>(
    mode === "edit" ? (plan.type as PlanType) : "LIVE"
  );
  const [usesLimit, setUsesLimit] = useState<UsesLimit>(
    mode === "edit" ? (plan.maxReservations == null ? "unlimited" : "limited") : "unlimited"
  );
  const [billingMode, setBillingMode] = useState<BillingMode | "">(
    mode === "edit" ? (plan.billingMode as BillingMode) ?? "" : ""
  );
  const [isPopular, setIsPopular] = useState<boolean>(
    mode === "edit" ? plan.isPopular : false
  );

  const displaySlug = mode === "create"
    ? (slugManuallyEdited ? slug : slugify(name))
    : undefined;

  const showRecurringDiscount = billingMode === "RECURRING" || billingMode === "BOTH";
  const showDistribution = planType === "LIVE" || planType === "ON_DEMAND";

  const inputClass = "w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-[var(--color-text)]";

  function handleSubmit(formData: FormData) {
    const nameVal = (formData.get("name") as string)?.trim();
    const slugVal = (formData.get("slug") as string)?.trim();
    const description = (formData.get("description") as string)?.trim() || null;
    const amountCents = Number(formData.get("amountCents"));
    const type = (formData.get("type") as PlanType) || "LIVE";
    const kind = (formData.get("validityKind") as ValidityKind) || "";
    const validityDays = kind === "days" ? parseOptionalInt(formData.get("validityDays")) : null;
    const validityPeriod = kind === "period"
      ? parseOptionalEnum(formData.get("validityPeriod"), ["MONTHLY", "QUARTERLY", "QUADRIMESTRAL", "SEMESTER", "ANNUAL"]) as ValidityPeriod | null
      : null;
    const billingModeVal = parseOptionalEnum(formData.get("billingMode"), ["ONE_TIME", "RECURRING", "BOTH"]) as BillingMode | null;
    const recurringDiscountRaw = parseOptionalInt(formData.get("recurringDiscountPercent"));
    const recurringDiscountPercent =
      (billingModeVal === "RECURRING" || billingModeVal === "BOTH") && recurringDiscountRaw != null
        ? Math.min(100, Math.max(0, recurringDiscountRaw))
        : undefined;
    const usesLimitVal = formData.get("usesLimit") as UsesLimit | null;
    const maxReservations = usesLimitVal === "limited" ? parseOptionalInt(formData.get("maxReservationsCount")) : null;
    const maxReservationsPerDay = parseOptionalInt(formData.get("maxReservationsPerDay"));
    const maxReservationsPerWeek = parseOptionalInt(formData.get("maxReservationsPerWeek"));
    const maxReservationsPerMonth = parseOptionalInt(formData.get("maxReservationsPerMonth"));
    const quotasRaw = (formData.get("quotas") as string) ?? "[]";
    let quotas: { categoryId: string; maxLessons: number }[] = [];
    try { quotas = JSON.parse(quotasRaw); } catch { quotas = []; }

    if (!nameVal || !slugVal || Number.isNaN(amountCents) || amountCents < 0) return;

    const payload = {
      name: nameVal,
      slug: slugVal,
      description,
      amountCents,
      type,
      validityDays: validityDays ?? undefined,
      validityPeriod: validityPeriod ?? undefined,
      billingMode: billingModeVal ?? undefined,
      recurringDiscountPercent,
      maxReservations: usesLimitVal === "unlimited" ? null : (maxReservations ?? undefined),
      // null (campo vacío) borra el tope al editar.
      maxReservationsPerDay,
      maxReservationsPerWeek,
      maxReservationsPerMonth,
      isPopular,
      quotas: type === "ON_DEMAND" ? quotas : undefined,
    };

    if (mode === "create") {
      startTransition(() => createPlan(payload));
    } else {
      startTransition(() => updatePlan(plan.id, payload));
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      {/* Hidden fields for create mode (controlled slug) */}
      {mode === "create" && (
        <>
          <input type="hidden" name="name" value={name} />
          <input type="hidden" name="slug" value={displaySlug} />
        </>
      )}

      <div>
        <label htmlFor="name" className="block text-sm font-medium text-[var(--color-text)] mb-1">
          Nombre
        </label>
        {mode === "create" ? (
          <>
            <input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              El nombre lo define el admin del centro (ej. &quot;Pack 6 clases&quot;, &quot;Membresía mensual&quot;).
            </p>
          </>
        ) : (
          <input
            id="name"
            name="name"
            required
            defaultValue={plan.name}
            className={inputClass}
          />
        )}
      </div>

      <div>
        <label htmlFor="slug" className="block text-sm font-medium text-[var(--color-text)] mb-1">
          Identificador del plan (slug)
        </label>
        {mode === "create" ? (
          <input
            id="slug"
            required
            value={displaySlug}
            onChange={(e) => {
              setSlugManuallyEdited(true);
              setSlug(e.target.value);
            }}
            placeholder="pack-6-clases"
            className={inputClass}
          />
        ) : (
          <input
            id="slug"
            name="slug"
            required
            defaultValue={plan.slug}
            className={inputClass}
          />
        )}
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          Se usará en el enlace único del plan (puedes editarlo).
        </p>
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-[var(--color-text)] mb-1">
          Descripción (opcional)
        </label>
        <textarea
          id="description"
          name="description"
          rows={2}
          defaultValue={mode === "edit" ? (plan.description ?? "") : undefined}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="amountCents" className="block text-sm font-medium text-[var(--color-text)] mb-1">
          Valor del plan
        </label>
        <input
          id="amountCents"
          name="amountCents"
          type="number"
          min={0}
          required
          defaultValue={mode === "edit" ? plan.amountCents : undefined}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          La moneda se toma de la configuración del centro.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-[var(--color-text)] mb-1">
          Tipo de plan
        </label>
        <select
          id="type"
          name="type"
          value={planType}
          onChange={(e) => setPlanType(e.target.value as PlanType)}
          className={inputClass}
        >
          {typeOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          {TYPE_OPTIONS.find((o) => o.value === planType)?.hint}
        </p>
      </div>

      {planType === "ON_DEMAND" && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/50 p-3 space-y-2">
          <p className="text-sm font-medium text-[var(--color-text)]">Cuotas por categoría</p>
          <p className="text-xs text-[var(--color-text-muted)]">
            Define cuántas lecciones puede desbloquear el estudiante por categoría.
          </p>
          <QuotaEditor categories={categories} initialQuotas={initialQuotas} />
        </div>
      )}

      {planType === "MEMBERSHIP_ON_DEMAND" && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/50 p-3">
          <p className="text-sm text-[var(--color-text-muted)]">
            Este plan dará acceso ilimitado a toda la biblioteca virtual.
          </p>
        </div>
      )}

      <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/50 p-3 space-y-3">
        <p className="text-sm font-medium text-[var(--color-text)]">Vigencia</p>
        {mode === "create" && (
          <p className="text-xs text-[var(--color-text-muted)] mb-2">
            ¿Cómo es la vigencia del plan?
          </p>
        )}
        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="validityKind"
              value="days"
              checked={validityKind === "days"}
              onChange={() => setValidityKind("days")}
              className="rounded-full border-[var(--color-border)]"
            />
            <span className="text-sm text-[var(--color-text)]">Por días</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="validityKind"
              value="period"
              checked={validityKind === "period"}
              onChange={() => setValidityKind("period")}
              className="rounded-full border-[var(--color-border)]"
            />
            <span className="text-sm text-[var(--color-text)]">Por período</span>
          </label>
        </div>
        {validityKind === "days" && (
          <div className="mt-3">
            <label htmlFor="validityDays" className="block text-xs text-[var(--color-text-muted)] mb-0.5">
              Días
            </label>
            <input
              id="validityDays"
              name="validityDays"
              type="number"
              min={1}
              required={mode === "create"}
              placeholder="ej. 15"
              value={validityDaysInput}
              onChange={(e) => setValidityDaysInput(e.target.value)}
              className="w-full max-w-[120px] rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)]"
            />
          </div>
        )}
        {validityKind === "period" && (
          <div className="mt-3">
            <label htmlFor="validityPeriod" className="block text-xs text-[var(--color-text-muted)] mb-0.5">
              {mode === "create" ? "Período (1 por ese período)" : "Período"}
            </label>
            <select
              id="validityPeriod"
              name="validityPeriod"
              required={mode === "create"}
              value={validityPeriodInput}
              onChange={(e) => setValidityPeriodInput(e.target.value as ValidityPeriod | "")}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)]"
            >
              <option value="">Selecciona período</option>
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {validityKind !== "" && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/50 p-3 space-y-3">
          <p className="text-sm font-medium text-[var(--color-text)]">
            ¿Cuántas veces puede asistir el cliente en ese período?
          </p>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="usesLimit"
                value="unlimited"
                checked={usesLimit === "unlimited"}
                onChange={() => setUsesLimit("unlimited")}
                className="rounded-full border-[var(--color-border)]"
              />
              <span className="text-sm text-[var(--color-text)]">Ilimitado</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="usesLimit"
                value="limited"
                checked={usesLimit === "limited"}
                onChange={() => setUsesLimit("limited")}
                className="rounded-full border-[var(--color-border)]"
              />
              <span className="text-sm text-[var(--color-text)]">Veces</span>
            </label>
          </div>
          {usesLimit === "limited" && (
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <input
                id="maxReservationsCount"
                name="maxReservationsCount"
                type="number"
                min={1}
                placeholder="ej. 5 u 8"
                defaultValue={mode === "edit" ? (plan.maxReservations ?? "") : undefined}
                className="w-24 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)]"
              />
              <span className="text-sm text-[var(--color-text-muted)]">
                {validityKind === "days"
                  ? `veces en esos ${validityDaysInput ? validityDaysInput + " " : ""}días`
                  : validityPeriodInput
                    ? `veces en el ${PERIOD_LABEL_SINGULAR[validityPeriodInput]}`
                    : "veces en el período"}
              </span>
            </div>
          )}
          {mode === "create" && (
            <p className="text-xs text-[var(--color-text-muted)]">
              Ej. ilimitado mensual, 5 veces en 15 días, 8 veces al mes con máx 4 por semana.
            </p>
          )}
        </div>
      )}

      {validityKind !== "" && showDistribution && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/50 p-3 space-y-3">
          <p className="text-sm font-medium text-[var(--color-text)]">
            Distribución dentro del período (opcional)
          </p>
          {mode === "create" && (
            <p className="text-xs text-[var(--color-text-muted)]">
              Límites para que no consuman todo de una. Ej. 8 veces al mes, máx 4 por semana.
            </p>
          )}
          <p id="maxReservationsPerMonth-help" className="text-xs text-[var(--color-text-muted)]">
            &quot;Por mes&quot; cuenta desde la fecha de compra (en un trimestral: 3 meses), y se alarga si el plan se congela.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="maxReservationsPerDay" className="block text-xs text-[var(--color-text-muted)] mb-0.5">
                Máx por día
              </label>
              <input
                id="maxReservationsPerDay"
                name="maxReservationsPerDay"
                type="number"
                min={1}
                placeholder="—"
                defaultValue={mode === "edit" ? (plan.maxReservationsPerDay ?? "") : undefined}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)]"
              />
            </div>
            <div>
              <label htmlFor="maxReservationsPerWeek" className="block text-xs text-[var(--color-text-muted)] mb-0.5">
                Máx por semana
              </label>
              <input
                id="maxReservationsPerWeek"
                name="maxReservationsPerWeek"
                type="number"
                min={1}
                placeholder="ej. 4"
                defaultValue={mode === "edit" ? (plan.maxReservationsPerWeek ?? "") : undefined}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)]"
              />
            </div>
            <div>
              <label htmlFor="maxReservationsPerMonth" className="block text-xs text-[var(--color-text-muted)] mb-0.5">
                Máx por mes
              </label>
              <input
                id="maxReservationsPerMonth"
                name="maxReservationsPerMonth"
                type="number"
                min={1}
                placeholder="ej. 12"
                aria-describedby="maxReservationsPerMonth-help"
                defaultValue={mode === "edit" ? (plan.maxReservationsPerMonth ?? "") : undefined}
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)]"
              />
            </div>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="billingMode" className="block text-sm font-medium text-[var(--color-text)] mb-1">
          Modalidad de cobro
        </label>
        <select
          id="billingMode"
          name="billingMode"
          value={billingMode}
          onChange={(e) => setBillingMode((e.target.value || "") as BillingMode | "")}
          className={inputClass}
        >
          <option value="">—</option>
          <option value="ONE_TIME">Solo pago único</option>
          <option value="RECURRING">Solo recurrente</option>
          <option value="BOTH">Pago único y recurrente</option>
        </select>
      </div>

      {showRecurringDiscount && (
        <div>
          <label htmlFor="recurringDiscountPercent" className="block text-sm font-medium text-[var(--color-text)] mb-1">
            Descuento % si recurrente (0–100)
          </label>
          <input
            id="recurringDiscountPercent"
            name="recurringDiscountPercent"
            type="number"
            min={0}
            max={100}
            placeholder="0"
            defaultValue={mode === "edit" ? (plan.recurringDiscountPercent ?? "") : undefined}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Por ejemplo 10 = 10% de descuento sobre el precio al elegir suscripción recurrente.
          </p>
        </div>
      )}

      <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/50 p-3">
        <label className="inline-flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={isPopular}
            onChange={(e) => setIsPopular(e.target.checked)}
            className="mt-0.5 rounded border-[var(--color-border)]"
          />
          <span>
            <span className="block text-sm font-medium text-[var(--color-text)]">
              Destacar como &ldquo;Popular&rdquo; en la tienda
            </span>
            <span className="block text-xs text-[var(--color-text-muted)]">
              Solo un plan puede estar marcado como popular a la vez. Si marcas este, se
              desmarcará cualquier otro del mismo centro.
            </span>
          </span>
        </label>
      </div>

      {slugError && (
        <p className="text-sm text-[var(--color-error)]">Ese slug ya existe en este centro.</p>
      )}

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
        >
          {isPending ? "Guardando…" : mode === "create" ? "Crear plan" : "Guardar cambios"}
        </button>
        <Button href="/panel/planes" variant="secondary">
          Cancelar
        </Button>
      </div>
    </form>
  );
}
