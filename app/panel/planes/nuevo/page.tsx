import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { isAdminRole } from "@/lib/domain/role";
import { centerRepository, onDemandCategoryRepository } from "@/lib/adapters/db";
import { liveModalityLabel } from "@/lib/domain/store-plans";
import { Button } from "@/components/ui/Button";
import { PlanForm } from "../PlanForm";

export default async function PanelPlanesNuevoPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/auth/login?callbackUrl=/panel/planes/nuevo");
  if (!isAdminRole(session.user.role)) redirect("/panel");

  const centerId = session.user.centerId!;
  const { error } = await searchParams;

  const [categories, center] = await Promise.all([
    onDemandCategoryRepository.findByCenterId(centerId),
    centerRepository.findById(centerId),
  ]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-display text-section text-[var(--color-primary)] mb-2">
        Nuevo plan
      </h1>
      <p className="text-[var(--color-text-muted)] mb-6">
        Crea un plan de pago (pack o membresía) para este centro.
      </p>
      <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-md)]">
        <PlanForm
          mode="create"
          liveLabel={liveModalityLabel(center?.liveModalityLabel)}
          slugError={error === "slug"}
          categories={categories}
        />
      </div>
      <div className="mt-6">
        <Button href="/panel/planes" variant="secondary">
          Volver a planes
        </Button>
      </div>
    </div>
  );
}
