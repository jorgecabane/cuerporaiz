import type { ISiteConfigRepository } from "@/lib/ports/site-config-repository";
import type { SiteConfig } from "@/lib/domain/site-config";
import type { UpsertSiteConfigInput } from "@/lib/dto/site-config-dto";
import { prisma } from "./prisma";

function toDomain(r: {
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
}): SiteConfig {
  return {
    id: r.id,
    centerId: r.centerId,
    heroEyebrow: r.heroEyebrow,
    heroTitle: r.heroTitle,
    heroSubtitle: r.heroSubtitle,
    heroImageUrl: r.heroImageUrl,
    logoUrl: r.logoUrl,
    logoIncludesName: r.logoIncludesName,
    footerTagline: r.footerTagline,
    logoLightUrl: r.logoLightUrl,
    markUrl: r.markUrl,
    heroEmphasisColor: r.heroEmphasisColor,
    faviconUrl: r.faviconUrl,
    colorPrimary: r.colorPrimary,
    colorSecondary: r.colorSecondary,
    colorAccent: r.colorAccent,
    contactEmail: r.contactEmail,
    contactPhone: r.contactPhone,
    contactAddress: r.contactAddress,
    instagramUrl: r.instagramUrl,
    facebookUrl: r.facebookUrl,
    whatsappUrl: r.whatsappUrl,
    youtubeUrl: r.youtubeUrl,
    blogEnabled: r.blogEnabled,
    blogLabel: r.blogLabel,
    blogHeroTitle: r.blogHeroTitle,
    blogHeroSubtitle: r.blogHeroSubtitle,
    headerNavLabelHowItWorks: r.headerNavLabelHowItWorks,
    headerNavLabelInPerson: r.headerNavLabelInPerson,
    headerNavLabelOnline: r.headerNavLabelOnline,
    headerNavLabelContact: r.headerNavLabelContact,
    libraryHeroTitle: r.libraryHeroTitle,
    libraryHeroDescription: r.libraryHeroDescription,
    libraryHeroImageUrl: r.libraryHeroImageUrl,
    seoTitle: r.seoTitle,
    seoDescription: r.seoDescription,
    heroOverlayEnabled: r.heroOverlayEnabled,
    firstClassInfo: r.firstClassInfo,
    visitVisible: r.visitVisible,
    visitTitle: r.visitTitle,
    visitIntro: r.visitIntro,
    visitHeroImageUrl: r.visitHeroImageUrl,
    visitVideoUrl: r.visitVideoUrl,
    visitParking: r.visitParking,
    visitTransit: r.visitTransit,
  };
}

export const siteConfigRepository: ISiteConfigRepository = {
  async findByCenterId(centerId: string) {
    const r = await prisma.centerSiteConfig.findUnique({ where: { centerId } });
    return r ? toDomain(r) : null;
  },

  async upsert(centerId: string, data: UpsertSiteConfigInput) {
    const r = await prisma.centerSiteConfig.upsert({
      where: { centerId },
      create: { centerId, ...data },
      update: data,
    });
    return toDomain(r);
  },
};
