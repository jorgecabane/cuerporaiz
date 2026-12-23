import { getDefaultCenter } from "./default-center";

/**
 * Centro que procesan los crons de este deployment (`NEXT_PUBLIC_DEFAULT_CENTER_SLUG`).
 * Cada deployment sirve un solo centro y arma links con su propia URL base, así que
 * nunca procesa otros centros. Sin slug (o slug desconocido) no procesa nada.
 */
export async function getCronCenterId(cron: string): Promise<string | null> {
  const center = await getDefaultCenter();
  if (!center) {
    console.error(`[cron:${cron}] sin centro para NEXT_PUBLIC_DEFAULT_CENTER_SLUG; no se procesa nada`);
    return null;
  }
  return center.id;
}
