import { TiendaPlans, type SerializedPlan } from "@/app/panel/tienda/TiendaPlans";

/** Planes completos en /horarios (mismas tarjetas que la tienda; "Comprar" pasa por login). */
export function PlansSection({ plans, liveLabel }: { plans: SerializedPlan[]; liveLabel: string }) {
  if (plans.length === 0) return null;
  return (
    <section
      id="planes"
      className="bg-[var(--color-surface)] px-[var(--space-4)] py-[var(--space-24)] md:px-[var(--space-8)]"
      aria-labelledby="planes-heading"
    >
      <div className="mx-auto max-w-6xl">
        <h2 id="planes-heading" className="text-section font-display font-semibold text-[var(--color-primary)]">
          Planes
        </h2>
        <p className="mt-[var(--space-3)] mb-[var(--space-8)] max-w-prose text-[var(--color-text-muted)]">
          Todos los planes comienzan el día que pagas. El pago es seguro, a través de MercadoPago.
        </p>
        <TiendaPlans plans={plans} liveLabel={liveLabel} buyHrefPrefix="/panel/tienda?plan=" />
      </div>
    </section>
  );
}
