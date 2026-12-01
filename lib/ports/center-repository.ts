import type { Center } from "@/lib/domain";
import type { LiveModalityLabel } from "@/lib/domain/store-plans";

export interface CenterPoliciesUpdate {
  cancelBeforeMinutes?: number;
  maxNoShowsPerMonth?: number;
  bookBeforeMinutes?: number;
  notifyWhenSlotFreed?: boolean;
  instructorCanReserveForStudent?: boolean;
  allowTrialClassPerPerson?: boolean;
  showClassRosterToStudents?: boolean;
  planExpiringNoticeDays?: number;
  liveModalityLabel?: LiveModalityLabel;
  calendarStartHour?: number;
  calendarEndHour?: number;
  calendarWeekStartDay?: number;
  defaultClassDurationMinutes?: number;
  welcomeEmailCustomBody?: string;
}

export interface ICenterRepository {
  findById(id: string): Promise<Center | null>;
  findBySlug(slug: string): Promise<Center | null>;
  create(data: { name: string; slug: string }): Promise<Center>;
  updatePolicies(centerId: string, data: CenterPoliciesUpdate): Promise<Center | null>;
}
