"use server";

import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isAdminRole } from "@/lib/domain/role";
import { centerRepository } from "@/lib/adapters/db";
import type { CenterPoliciesUpdate } from "@/lib/ports";
import {
  MAX_BOOK_BEFORE_MINUTES,
  MAX_CANCEL_BEFORE_MINUTES,
  MAX_PLAN_EXPIRING_NOTICE_DAYS,
  MIN_PLAN_EXPIRING_NOTICE_DAYS,
} from "@/lib/domain/center-policy";
import { LIVE_MODALITY_LABELS } from "@/lib/domain/store-plans";

export async function updateCenterPolicies(
  centerId: string,
  data: CenterPoliciesUpdate
): Promise<{ error?: string }> {
  const session = await auth();
  if (!session?.user || !isAdminRole(session.user.role)) {
    redirect("/auth/login");
  }
  if (session.user.centerId !== centerId) {
    redirect("/panel");
  }
  if (
    (data.cancelBeforeMinutes !== undefined &&
      (data.cancelBeforeMinutes < 0 || data.cancelBeforeMinutes > MAX_CANCEL_BEFORE_MINUTES)) ||
    (data.maxNoShowsPerMonth !== undefined && (data.maxNoShowsPerMonth < 0 || data.maxNoShowsPerMonth > 31)) ||
    (data.bookBeforeMinutes !== undefined &&
      (data.bookBeforeMinutes < 0 || data.bookBeforeMinutes > MAX_BOOK_BEFORE_MINUTES)) ||
    (data.calendarStartHour !== undefined && (data.calendarStartHour < 0 || data.calendarStartHour > 12)) ||
    (data.calendarEndHour !== undefined && (data.calendarEndHour < 12 || data.calendarEndHour > 24)) ||
    (data.defaultClassDurationMinutes !== undefined && (data.defaultClassDurationMinutes < 15 || data.defaultClassDurationMinutes > 240)) ||
    (data.welcomeEmailCustomBody !== undefined && data.welcomeEmailCustomBody.length > 1000) ||
    (data.planExpiringNoticeDays !== undefined &&
      (!Number.isInteger(data.planExpiringNoticeDays) ||
        data.planExpiringNoticeDays < MIN_PLAN_EXPIRING_NOTICE_DAYS ||
        data.planExpiringNoticeDays > MAX_PLAN_EXPIRING_NOTICE_DAYS)) ||
    (data.liveModalityLabel !== undefined && !(data.liveModalityLabel in LIVE_MODALITY_LABELS))
  ) {
    return { error: "Valores fuera de rango" };
  }
  if (
    data.calendarStartHour !== undefined &&
    data.calendarEndHour !== undefined &&
    data.calendarStartHour >= data.calendarEndHour
  ) {
    return { error: "La hora de inicio debe ser menor que la hora de fin" };
  }
  await centerRepository.updatePolicies(centerId, data);
  revalidatePath("/panel/configuracion");
  return {};
}
