import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteSectionRepository } from "@/lib/adapters/db";
import { buildSiteMetadata } from "@/lib/seo/metadata";
import { FaqSection } from "@/components/sections/home";
import { toFaqItems } from "@/lib/domain/site-config";
import { getTrialOffer } from "@/lib/application/trial-class";
import { getDefaultCenter } from "@/lib/server/default-center";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  return buildSiteMetadata({ path: "/preguntas-frecuentes", title: "Preguntas frecuentes" });
}

async function loadFaqSection() {
  const center = await getDefaultCenter();
  if (!center) return null;
  const [sections, trialOffer] = await Promise.all([
    siteSectionRepository.findByCenterId(center.id),
    getTrialOffer(center.id),
  ]);
  const faq = sections.find((s) => s.sectionKey === "faq");
  return faq?.visible ? { faq, trialOffer } : null;
}

export default async function PreguntasFrecuentesPage() {
  const loaded = await loadFaqSection();
  const faq = loaded?.faq ?? null;
  const items = loaded ? toFaqItems(loaded.faq.items, loaded.trialOffer) : [];
  if (items.length === 0) notFound();

  return (
    <div>
      <FaqSection
        title={faq?.title ?? undefined}
        subtitle={faq?.subtitle ?? undefined}
        items={items}
        headingLevel="h1"
      />
    </div>
  );
}
