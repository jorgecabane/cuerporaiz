import type { Metadata } from "next";
import { onDemandCategoryRepository } from "@/lib/adapters/db";
import { prisma } from "@/lib/adapters/db/prisma";
import { PublicCatalog } from "@/components/biblioteca/PublicCatalog";
import type { CategoryData } from "@/components/biblioteca/types";
import { buildSiteMetadata } from "@/lib/seo/metadata";
import { getPublicSiteBranding } from "@/lib/server/site-branding";
import { getLibraryPacks } from "@/lib/application/get-library-packs";
import { getDefaultCenter } from "@/lib/server/default-center";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const { centerName } = await getPublicSiteBranding();
  return buildSiteMetadata({
    path: "/catalogo",
    title: `Catálogo de prácticas — ${centerName}`,
    description:
      "Explora las categorías de prácticas de yoga on demand: clases grabadas para practicar a tu ritmo, donde y cuando quieras.",
  });
}

async function resolveCenter() {
  const bySlug = await getDefaultCenter();
  if (bySlug) return bySlug;
  return prisma.center.findFirst();
}

export default async function CatalogoPage() {
  const center = await resolveCenter();
  if (!center) return <p className="p-8 text-[var(--color-text-muted)]">Centro no configurado.</p>;

  const [categoriesTree, packs] = await Promise.all([
    onDemandCategoryRepository.findPublishedTreeByCenterId(center.id),
    getLibraryPacks(center.id),
  ]);
  const categories: CategoryData[] = categoriesTree.map((cat) => ({
    id: cat.id,
    name: cat.name,
    description: cat.description ?? null,
    thumbnailUrl: cat.thumbnailUrl ?? null,
    practices: cat.practices.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      thumbnailUrl: p.thumbnailUrl ?? null,
      categoryId: cat.id,
      lessons: p.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        description: l.description,
        durationMinutes: l.durationMinutes,
        level: l.level,
        intensity: l.intensity,
        targetAudience: l.targetAudience,
        equipment: l.equipment,
        tags: l.tags,
        thumbnailUrl: l.thumbnailUrl,
        promoVideoUrl: l.promoVideoUrl,
        videoUrl: null,
        practiceId: l.practiceId,
      })),
    })),
  }));

  return <PublicCatalog categories={categories} packs={packs} />;
}
