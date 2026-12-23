import { z } from "zod";
import { SECTION_BACKGROUNDS, SECTION_LAYOUTS } from "@/lib/domain/site-config";

const hexColorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Color hex inválido")
  .nullable()
  .optional();

const httpsUrlSchema = z
  .string()
  .url()
  .refine((url) => url.startsWith("https://"), "Solo URLs https://")
  .nullable()
  .optional();

// Imágenes/assets del sitio: pueden ser URLs externas https:// (ej. Sanity CDN) o
// rutas same-origin que empiezan con "/" (assets bundled o uploads servidos por la
// app, ej. "/checkout-icons/mphands.svg" — que SiteLogoMark renderiza como <img src>).
// Se rechaza protocol-relative "//host" y esquemas peligrosos (http://, javascript:, …).
const assetUrlSchema = z
  .string()
  .refine(
    (v) => /^https:\/\/\S+$/.test(v) || /^\/(?!\/)\S*$/.test(v),
    "Debe ser una URL https:// o una ruta que empiece con /",
  )
  .nullable()
  .optional();

export const upsertSiteConfigSchema = z.object({
  heroEyebrow: z.string().trim().max(100).nullable().optional(),
  heroTitle: z.string().nullable().optional(),
  heroSubtitle: z.string().nullable().optional(),
  heroImageUrl: assetUrlSchema,
  logoUrl: assetUrlSchema,
  faviconUrl: assetUrlSchema,
  colorPrimary: hexColorSchema,
  colorSecondary: hexColorSchema,
  colorAccent: hexColorSchema,
  contactEmail: z.string().email().nullable().optional(),
  contactPhone: z.string().nullable().optional(),
  contactAddress: z.string().nullable().optional(),
  instagramUrl: httpsUrlSchema,
  facebookUrl: httpsUrlSchema,
  whatsappUrl: httpsUrlSchema,
  youtubeUrl: httpsUrlSchema,
  blogEnabled: z.boolean().optional(),
  blogLabel: z.string().trim().min(1).max(40).optional(),
  blogHeroTitle: z.string().trim().max(200).nullable().optional(),
  blogHeroSubtitle: z.string().trim().max(400).nullable().optional(),
  headerNavLabelHowItWorks: z.string().trim().max(40).nullable().optional(),
  headerNavLabelInPerson: z.string().trim().max(40).nullable().optional(),
  headerNavLabelOnline: z.string().trim().max(40).nullable().optional(),
  headerNavLabelContact: z.string().trim().max(40).nullable().optional(),
  libraryHeroTitle: z.string().trim().max(120).nullable().optional(),
  libraryHeroDescription: z.string().trim().max(300).nullable().optional(),
  libraryHeroImageUrl: assetUrlSchema,
  seoTitle: z.string().trim().max(120).nullable().optional(),
  seoDescription: z.string().trim().max(300).nullable().optional(),
  heroOverlayEnabled: z.boolean().optional(),
  firstClassInfo: z.string().trim().max(1000).nullable().optional(),
  visitVisible: z.boolean().optional(),
  visitTitle: z.string().trim().max(120).nullable().optional(),
  visitIntro: z.string().trim().max(600).nullable().optional(),
  visitHeroImageUrl: assetUrlSchema,
  visitVideoUrl: httpsUrlSchema,
  visitParking: z.string().trim().max(200).nullable().optional(),
  visitTransit: z.string().trim().max(200).nullable().optional(),
  logoIncludesName: z.boolean().optional(),
  footerTagline: z.string().trim().max(160).nullable().optional(),
  logoLightUrl: assetUrlSchema,
  markUrl: assetUrlSchema,
  heroEmphasisColor: hexColorSchema,
});
export type UpsertSiteConfigInput = z.infer<typeof upsertSiteConfigSchema>;

export const updateSiteSectionSchema = z.object({
  title: z.string().nullable().optional(),
  subtitle: z.string().nullable().optional(),
  visible: z.boolean().optional(),
  background: z.enum(SECTION_BACKGROUNDS).nullable().optional(),
  layout: z.enum(SECTION_LAYOUTS).nullable().optional(),
});
export type UpdateSiteSectionInput = z.infer<typeof updateSiteSectionSchema>;

const hrefSchema = z
  .string()
  .trim()
  .max(500, "Máximo 500 caracteres")
  .refine(
    (v) =>
      v === "" ||
      /^\/(?:#[A-Za-z0-9_-]+|[A-Za-z0-9_\-./?=&%#]*)$/.test(v) ||
      /^https?:\/\//.test(v) ||
      /^mailto:/.test(v) ||
      /^tel:/.test(v),
    "Usa una ruta interna (/#anchor, /ruta), URL https://, mailto: o tel:",
  )
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const createSiteSectionItemSchema = z.object({
  title: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  linkUrl: z.string().nullable().optional(),
  href: hrefSchema,
  userId: z.string().nullable().optional(),
});
export type CreateSiteSectionItemInput = z.infer<typeof createSiteSectionItemSchema>;

export const updateSiteSectionItemSchema = createSiteSectionItemSchema;
export type UpdateSiteSectionItemInput = z.infer<typeof updateSiteSectionItemSchema>;

export const reorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)),
});
export type ReorderInput = z.infer<typeof reorderSchema>;
