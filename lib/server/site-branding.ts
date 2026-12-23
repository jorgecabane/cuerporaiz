import { SITE_NAME } from "@/lib/constants/copy";
import { getSiteContext } from "@/lib/seo/metadata";

const ENV_SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? null;

export interface SiteBranding {
  /** URL del logo configurado en /panel/sitio (Sanity CDN). null si el admin no subió. */
  logoUrl: string | null;
  /** El logo es un wordmark: el header no repite el nombre en texto. */
  logoIncludesName: boolean;
  /** Versión clara del logo para fondos oscuros. null = usa logoUrl. */
  logoLightUrl: string | null;
  /** Correo de contacto del centro (config) o NEXT_PUBLIC_SUPPORT_EMAIL. null si no hay ninguno. */
  supportEmail: string | null;
  /** Nombre del centro (default si no hay config). */
  centerName: string;
}

/**
 * Devuelve el logo + nombre del centro para los headers públicos.
 * Server-only: úsalo desde un Server Component / layout.
 * Nunca tira: si el centro o la config no existen, cae a `SITE_NAME` y `logoUrl: null`.
 */
export async function getPublicSiteBranding(): Promise<SiteBranding> {
  const fallback: SiteBranding = { logoUrl: null, logoIncludesName: false, logoLightUrl: null, supportEmail: ENV_SUPPORT_EMAIL, centerName: SITE_NAME };
  const ctx = await getSiteContext();
  if (!ctx) return fallback;
  return {
    logoUrl: ctx.siteConfig?.logoUrl ?? null,
    logoIncludesName: ctx.siteConfig?.logoIncludesName ?? false,
    logoLightUrl: ctx.siteConfig?.logoLightUrl ?? null,
    supportEmail: ctx.siteConfig?.contactEmail ?? ENV_SUPPORT_EMAIL,
    centerName: ctx.center.name || SITE_NAME,
  };
}
