import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/constants/copy";
import { cache } from "react";
import { centerRepository, siteConfigRepository } from "@/lib/adapters/db";
import type { SiteConfig } from "@/lib/domain/site-config";
import { absoluteUrl, getSiteUrl, resolveImageUrl } from "./urls";
import { withSanityImageParams } from "@/lib/sanity/image";

type Center = { id: string; name: string; slug: string; timezone: string };
type SiteContext = { center: Center; siteConfig: SiteConfig | null };

export const getSiteContext = cache(async (): Promise<SiteContext | null> => {
  const slug = process.env.NEXT_PUBLIC_DEFAULT_CENTER_SLUG;
  if (!slug) return null;
  try {
    const center = await centerRepository.findBySlug(slug);
    if (!center) return null;
    const siteConfig = await siteConfigRepository.findByCenterId(center.id);
    return {
      center: { id: center.id, name: center.name, slug: center.slug, timezone: center.timezone },
      siteConfig,
    };
  } catch {
    return null;
  }
});

export interface BuildSiteMetadataOpts {
  /** Page-specific title. Falls back to site name + default tagline. */
  title?: string;
  /** Page-specific description. Falls back to heroSubtitle. */
  description?: string;
  /** Path relative to site root (e.g. "/", "/sobre", "/catalogo/abc"). */
  path: string;
  /** Page-specific image. Relative or absolute. Falls back to heroImageUrl, then to /opengraph-image. */
  image?: string | null;
  /** OG type. Defaults to "website". */
  type?: "website" | "article";
  /** Marks this page as not indexable (sitemap still lists it if you add it). */
  noIndex?: boolean;
}

/** Defaults neutros: cada centro define su título y descripción SEO en el panel (Marca → SEO). */
const DEFAULT_TAGLINE = "yoga presencial y online";
const defaultDescription = (siteName: string) =>
  `${siteName}: clases de yoga presenciales y online, planes y reservas.`;

export async function buildSiteMetadata(opts: BuildSiteMetadataOpts): Promise<Metadata> {
  const ctx = await getSiteContext();
  const siteName = ctx?.center.name ?? SITE_NAME;
  const defaultTitle = `${siteName} — ${DEFAULT_TAGLINE}`;

  const title = opts.title ?? ctx?.siteConfig?.seoTitle ?? defaultTitle;
  const description = opts.description ?? ctx?.siteConfig?.seoDescription ?? defaultDescription(siteName);
  const canonicalPath = opts.path.startsWith("/") ? opts.path : `/${opts.path}`;
  const urlAbsolute = absoluteUrl(canonicalPath);

  // Page-specific image (blog cover, category thumbnail, etc) wins. Otherwise we
  // point to the dynamic `/opengraph-image` route (app/opengraph-image.tsx).
  // Setting an explicit URL here is required because declaring an `openGraph`
  // object prevents Next.js from auto-wiring the file-based OG image.
  const imageUrl = resolveImageUrl(opts.image ?? null) ?? absoluteUrl("/opengraph-image");
  const openGraphImages = [{ url: imageUrl, width: 1200, height: 630, alt: title }];
  const twitterImages = [imageUrl];

  const favicon = ctx?.siteConfig?.faviconUrl ?? null;
  const icons: Metadata["icons"] | undefined = favicon
    ? {
        icon: [
          { url: withSanityImageParams(favicon, { w: 32, h: 32, fit: "crop" }), sizes: "32x32" },
          { url: withSanityImageParams(favicon, { w: 192, h: 192, fit: "crop" }), sizes: "192x192" },
        ],
        apple: withSanityImageParams(favicon, { w: 180, h: 180, fit: "crop" }),
        shortcut: withSanityImageParams(favicon, { w: 32, h: 32, fit: "crop" }),
      }
    : undefined;

  return {
    metadataBase: new URL(getSiteUrl()),
    title,
    description,
    applicationName: siteName,
    alternates: { canonical: canonicalPath },
    robots: opts.noIndex ? { index: false, follow: false } : undefined,
    icons,
    openGraph: {
      title,
      description,
      url: urlAbsolute,
      siteName,
      locale: "es_CL",
      type: opts.type ?? "website",
      images: openGraphImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: twitterImages,
    },
  };
}
