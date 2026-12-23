import { NextResponse } from "next/server";
import { refreshExpiringMpTokens } from "@/lib/application/mp-token-refresh";
import { isCronAuthorized } from "@/lib/utils/cron-auth";
import { getCronCenterId } from "@/lib/server/cron-center";

/** Renueva los tokens de MercadoPago que vencen dentro de 30 días. */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const centerId = await getCronCenterId("mp-token-refresh");
  if (!centerId) return NextResponse.json({ error: "no-center" }, { status: 500 });

  const result = await refreshExpiringMpTokens(new Date(), centerId);
  return NextResponse.json({ ok: true, ...result });
}
