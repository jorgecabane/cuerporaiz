import { formatMoney } from "./money";
export const SECTION_KEYS = [
  "hero",
  "about",
  "how-it-works",
  "schedule",
  "plans",
  "on-demand",
  "events",
  "disciplines",
  "team",
  "testimonials",
  "cta",
  "contact",
  "faq",
  "gallery",
  "playlist",
  "newsletter",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

/** Fondos de sección configurables (colores de marca del centro). */
export const SECTION_BACKGROUNDS = ["primary", "secondary"] as const;
export type SectionBackground = (typeof SECTION_BACKGROUNDS)[number];

/** Variantes de diseño de sección (hoy solo la galería las usa). */
export const SECTION_LAYOUTS = ["grid", "staggered"] as const;
export type SectionLayout = (typeof SECTION_LAYOUTS)[number];

/** Valida un valor guardado como texto; cualquier otro valor cae a null (default del componente). */
function pickIn<T extends string>(values: readonly T[], v: string | null): T | null {
  return values.includes(v as T) ? (v as T) : null;
}
export const parseSectionBackground = (v: string | null) => pickIn(SECTION_BACKGROUNDS, v);
export const parseSectionLayout = (v: string | null) => pickIn(SECTION_LAYOUTS, v);

export interface SiteConfig {
  id: string;
  centerId: string;
  heroEyebrow: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroImageUrl: string | null;
  logoUrl: string | null;
  logoIncludesName: boolean;
  footerTagline: string | null;
  logoLightUrl: string | null;
  markUrl: string | null;
  heroEmphasisColor: string | null;
  faviconUrl: string | null;
  colorPrimary: string | null;
  colorSecondary: string | null;
  colorAccent: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactAddress: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  whatsappUrl: string | null;
  youtubeUrl: string | null;
  blogEnabled: boolean;
  blogLabel: string;
  blogHeroTitle: string | null;
  blogHeroSubtitle: string | null;
  headerNavLabelHowItWorks: string | null;
  headerNavLabelInPerson: string | null;
  headerNavLabelOnline: string | null;
  headerNavLabelContact: string | null;
  libraryHeroTitle: string | null;
  libraryHeroDescription: string | null;
  libraryHeroImageUrl: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  heroOverlayEnabled: boolean;
  firstClassInfo: string | null;
  visitVisible: boolean;
  visitTitle: string | null;
  visitIntro: string | null;
  visitHeroImageUrl: string | null;
  visitVideoUrl: string | null;
  visitParking: string | null;
  visitTransit: string | null;
}

export interface SiteSection {
  id: string;
  centerId: string;
  sectionKey: SectionKey;
  title: string | null;
  subtitle: string | null;
  visible: boolean;
  sortOrder: number;
  background: SectionBackground | null;
  layout: SectionLayout | null;
}

export interface SiteSectionItem {
  id: string;
  sectionId: string;
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  linkUrl: string | null;
  href: string | null;
  userId: string | null;
  sortOrder: number;
}

export interface SiteSectionWithItems extends SiteSection {
  items: SiteSectionItem[];
}

/**
 * Preguntas frecuentes: title = pregunta, description = respuesta. Ignora ítems incompletos.
 * `{precio_prueba}` en la respuesta se reemplaza por "por $5.000" o "gratis" (Configuración).
 */
export function toFaqItems(
  items: SiteSectionItem[],
  trialOffer: { amountCents: number; currency: string } | null = null,
): { question: string; answer: string }[] {
  const trialPrice = trialOffer ? `por ${formatMoney(trialOffer.amountCents, trialOffer.currency)}` : "gratis";
  return items
    .filter((i) => i.title?.trim() && i.description?.trim())
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((i) => ({
      question: i.title!.trim(),
      answer: i.description!.trim().replaceAll("{precio_prueba}", trialPrice),
    }));
}
