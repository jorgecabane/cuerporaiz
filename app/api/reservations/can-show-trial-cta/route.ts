import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getTrialCta } from "@/lib/application/reserve-class";

/**
 * CTA de clase de prueba del alumno: gratis, comprarla (con precio) o reservarla (ya la compró).
 * `trialCta: null` = no mostrar.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id || !session.user.centerId) {
      return NextResponse.json({ trialCta: null });
    }
    const trialCta = await getTrialCta(session.user.id, session.user.centerId);
    return NextResponse.json({ trialCta });
  } catch (err) {
    console.error("[reservations can-show-trial-cta]", err);
    return NextResponse.json({ trialCta: null });
  }
}
