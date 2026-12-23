import { NextResponse } from "next/server";
import { prisma } from "@/lib/adapters/db/prisma";
import { userPlanRepository } from "@/lib/adapters/db";
import { validUntilAfterFreeze } from "@/lib/domain";
import { isCronAuthorized } from "@/lib/utils/cron-auth";
import { getCronCenterId } from "@/lib/server/cron-center";

/** Descongela los planes cuya fecha "Descongelar automáticamente el" ya llegó. */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const centerId = await getCronCenterId("plan-unfreeze");
  if (!centerId) return NextResponse.json({ error: "no-center" }, { status: 500 });

  const now = new Date();
  const due = await prisma.userPlan.findMany({
    where: { centerId, status: "FROZEN", frozenUntil: { lte: now } },
    select: { id: true, validUntil: true, frozenAt: true, subscriptionId: true },
  });

  for (const up of due) {
    await userPlanRepository.unfreeze(up.id, validUntilAfterFreeze(up, now));
  }

  return NextResponse.json({ ok: true, unfrozen: due.length });
}
