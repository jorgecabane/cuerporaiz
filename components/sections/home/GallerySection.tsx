import Link from "next/link";
import { AnimateIn } from "@/components/ui/AnimateIn";
import { ABOUT_IMAGE_CATEGORIES, type AboutImage } from "@/lib/domain/about-page";
import type { SectionLayout } from "@/lib/domain/site-config";

const MAX_PHOTOS = 6;
/** Variante escalonada: 3 fotos grandes, la del medio más abajo. */
const STAGGERED_PHOTOS = 3;

type GallerySectionProps = {
  title?: string;
  subtitle?: string;
  images: AboutImage[];
  /** "grid" (default): franja de 6 que mezcla categorías. "staggered": las 3 primeras según el orden de la galería. */
  layout?: SectionLayout;
};

/** Alterna categorías (retiros, clases, la sala) para que la franja muestre de todo. */
function pickMixed(images: AboutImage[], max: number): AboutImage[] {
  const queues = ABOUT_IMAGE_CATEGORIES.map((cat) =>
    images.filter((i) => i.visible && i.category === cat).sort((a, b) => a.sortOrder - b.sortOrder)
  );
  const picked: AboutImage[] = [];
  while (picked.length < max && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const next = q.shift();
      if (next && picked.length < max) picked.push(next);
    }
  }
  return picked;
}

function firstInOrder(images: AboutImage[], max: number): AboutImage[] {
  return images
    .filter((i) => i.visible)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, max);
}

export function GallerySection({ title, subtitle, images, layout = "grid" }: GallerySectionProps) {
  const staggered = layout === "staggered";
  const photos = staggered ? firstInOrder(images, STAGGERED_PHOTOS) : pickMixed(images, MAX_PHOTOS);
  if (photos.length === 0) return null;

  return (
    <section
      id="galeria"
      className="bg-[var(--color-surface)] px-[var(--space-4)] py-[var(--space-20)] md:px-[var(--space-8)] md:py-[var(--space-24)]"
      aria-labelledby="galeria-heading"
    >
      <div className="mx-auto max-w-6xl">
        <AnimateIn className="flex flex-col gap-[var(--space-4)] md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-[var(--color-secondary)]">
              {subtitle ?? "Galería"}
            </p>
            <h2
              id="galeria-heading"
              className="mt-[var(--space-3)] text-section font-display font-semibold text-[var(--color-primary)]"
            >
              {title ?? "En imágenes"}
            </h2>
          </div>
          <Link
            href="/sobre#galeria"
            className="text-sm font-medium text-[var(--color-secondary)] underline underline-offset-4"
          >
            Ver galería completa →
          </Link>
        </AnimateIn>

        <div
          className={`mt-[var(--space-10)] grid ${
            staggered
              ? "grid-cols-1 gap-[var(--space-5)] pb-[var(--space-16)] sm:grid-cols-3"
              : "grid-cols-2 gap-[var(--space-3)] md:grid-cols-3 md:gap-[var(--space-4)]"
          }`}
        >
          {photos.map((img, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={img.id}
              src={img.imageUrl}
              alt={img.caption ?? ""}
              loading="lazy"
              className={`w-full object-cover ${
                staggered
                  ? `aspect-[3/4] rounded-[var(--radius-2xl)] shadow-[var(--shadow-md)] ${i === 1 ? "sm:translate-y-[var(--space-16)]" : ""}`
                  : "aspect-[4/5] rounded-[var(--radius-md)] shadow-[var(--shadow-sm)]"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
