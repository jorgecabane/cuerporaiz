import { AnimateIn } from "@/components/ui/AnimateIn";
import { Button } from "@/components/ui/Button";
import { CTAS } from "@/lib/constants/copy";
import type { SectionBackground } from "@/lib/domain/site-config";
import { sectionToneStyle } from "./section-tone";

const DEFAULT_WHATSAPP_URL =
  "https://wa.me/56900000000?text=Hola%2C%20me%20interesa%20conocer%20m%C3%A1s";

type CtaItem = {
  title?: string | null;
  description?: string | null;
  linkUrl?: string | null;
};

type CtaSectionProps = {
  title?: string;
  subtitle?: string;
  items?: CtaItem[];
  whatsappUrl?: string;
  /** Fondo de marca de la sección (default: secundario). */
  background?: SectionBackground;
  /** Isotipo del centro sobre el título. */
  markUrl?: string | null;
};

export function CtaSection({ title, subtitle, items, whatsappUrl, background = "secondary", markUrl = null }: CtaSectionProps) {
  const bodyText = items?.[0]?.title ?? "Elige el formato que se adapte a tu ritmo. Comienza cuando quieras, desde donde estés.";
  const waUrl = whatsappUrl ?? DEFAULT_WHATSAPP_URL;

  return (
    <section
      id="contacto"
      className={`bg-[var(--section-bg)] px-[var(--space-4)] py-[var(--space-24)] md:px-[var(--space-8)] md:py-[var(--space-32)] ${
        background === "primary" ? "border-b border-white/10" : ""
      }`}
      style={sectionToneStyle(background)}
      aria-labelledby="cta-heading"
    >
      <div className="mx-auto max-w-3xl text-center">
        {markUrl && (
          <AnimateIn>
            {/* eslint-disable-next-line @next/next/no-img-element -- isotipo del centro (SVG/CDN), sin optimizador */}
            <img src={markUrl} alt="" aria-hidden className="mx-auto mb-[var(--space-6)] h-14 w-auto" />
          </AnimateIn>
        )}
        <AnimateIn>
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-white/60">
            {subtitle ?? "Comienza hoy"}
          </p>
        </AnimateIn>

        <AnimateIn delay={0.1}>
          <h2
            id="cta-heading"
            className="mt-[var(--space-4)] text-section font-display font-semibold text-white"
          >
            {title ?? "Tu práctica comienza aquí"}
          </h2>
        </AnimateIn>

        <AnimateIn delay={0.18}>
          <p className="mx-auto mt-[var(--space-5)] max-w-md text-base leading-relaxed text-white/75">
            {bodyText}
          </p>
        </AnimateIn>

        <AnimateIn delay={0.26}>
          <div className="mt-[var(--space-10)] flex flex-wrap justify-center gap-[var(--space-4)]">
            <Button
              href={waUrl}
              variant="light"
              className="!border-white/70 !text-white hover:!bg-white hover:!text-[var(--section-bg)]"
            >
              {CTAS.hablemos}
            </Button>
            <Button
              href="/panel/tienda"
              variant="primary"
              className="!bg-white !text-[var(--section-bg)] hover:!bg-white/90"
            >
              {CTAS.verOpciones}
            </Button>
          </div>
        </AnimateIn>
      </div>
    </section>
  );
}
