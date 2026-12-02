import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfigRepository, planRepository, disciplineRepository } from "@/lib/adapters/db";
import { buildSiteMetadata } from "@/lib/seo/metadata";
import { getPublicCenterTimezone } from "@/lib/datetime/center-timezone";
import { AgendaSection } from "@/components/sections/home";
import { AboutClassesSection } from "@/components/sections/horarios/AboutClassesSection";
import { FirstClassSection } from "@/components/sections/horarios/FirstClassSection";
import { PlansSection } from "@/components/sections/horarios/PlansSection";
import { loadMondayWeekSchedule } from "@/lib/server/schedule";
import { splitLines } from "@/lib/domain/embeds";
import { liveModalityLabel } from "@/lib/domain/store-plans";
import { formatMinutesAsShortSpanish } from "@/lib/domain/center-policy";
import { getDefaultCenter } from "@/lib/server/default-center";
import { serializePlan } from "@/app/panel/tienda/serialize-plan";
import { publicTrialCta } from "@/lib/domain/trial-cta";

export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  return buildSiteMetadata({
    path: "/horarios",
    title: "Horarios",
    description: "Horario semanal, clases de la semana, planes y qué esperar de cada práctica.",
  });
}

export default async function HorariosPage() {
  const center = await getDefaultCenter();
  if (!center) notFound();

  const tz = await getPublicCenterTimezone();
  const [siteConfig, plans, disciplines, schedule] = await Promise.all([
    siteConfigRepository.findByCenterId(center.id),
    planRepository.findManyByCenterId(center.id),
    disciplineRepository.findActiveByCenterId(center.id),
    loadMondayWeekSchedule(center.id, tz),
  ]);
  const modality = liveModalityLabel(center.liveModalityLabel);

  return (
    <div>
      <AgendaSection
        headingLevel="h1"
        title="Horarios"
        subtitle={siteConfig?.contactAddress ? `${modality} — ${siteConfig.contactAddress}` : modality}
        classes={schedule.classes}
        weekStart={schedule.weekStart}
        today={schedule.today}
        showPlans={false}
        showTrialHint={false}
        footer={
          <p className="mt-[var(--space-8)] border-t border-[var(--color-border)] pt-[var(--space-6)] text-sm text-[var(--color-text-muted)]">
            Puedes cancelar hasta {formatMinutesAsShortSpanish(center.cancelBeforeMinutes)} antes sin perder tu clase.
          </p>
        }
      />
      <AboutClassesSection
        classTypes={disciplines.map((d) => ({
          id: d.id,
          name: d.name,
          color: d.color,
          description: d.description,
          longDescription: d.longDescription,
          schedule: schedule.scheduleByDiscipline.get(d.id) ?? null,
        }))}
      />
      <PlansSection plans={plans.filter((p) => p.type === "LIVE").map((p) => serializePlan(p))} liveLabel={modality} />
      <FirstClassSection lines={splitLines(siteConfig?.firstClassInfo)} trialCta={publicTrialCta(plans)} />
    </div>
  );
}
