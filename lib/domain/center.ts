import type { LiveModalityLabel } from "./store-plans";
/**
 * Entidad de dominio: centro (tenant).
 * Sin referencias a Prisma ni a infraestructura.
 */
import type { CenterId } from "./user";

/** TZ por defecto cuando el centro no tiene una configurada. */
export const DEFAULT_TIMEZONE = "America/Santiago";

export interface Center {
  id: CenterId;
  name: string;
  slug: string;
  currency: string; // moneda del centro (ej. CLP); usada en planes
  /** IANA timezone para mostrar fechas en correos / UI cliente */
  timezone: string;
  /** Minutos antes del inicio para poder cancelar sin consumir clase */
  cancelBeforeMinutes: number;
  maxNoShowsPerMonth: number;
  /** Minutos mínimos que deben quedar antes del inicio para poder reservar */
  bookBeforeMinutes: number;
  notifyWhenSlotFreed: boolean;
  instructorCanReserveForStudent: boolean;
  allowTrialClassPerPerson: boolean;
  /** Alumno ve quién más tiene cupo confirmado en la misma clase (opt-in, default false) */
  showClassRosterToStudents: boolean;
  /** Días antes del vencimiento para avisar "vence pronto" (pantalla y correo) */
  planExpiringNoticeDays: number;
  /** Cómo se nombran los planes LIVE ante el alumno (Presencial, Online, …). */
  liveModalityLabel: LiveModalityLabel;
  calendarStartHour: number;
  calendarEndHour: number;
  calendarWeekStartDay: number;
  defaultClassDurationMinutes: number;
  bankTransferEnabled: boolean;
  bankName: string | null;
  bankAccountType: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
  bankAccountRut: string | null;
  bankAccountEmail: string | null;
  /** Toggles secundarios del plugin de transferencia bancaria */
  bankTransferAcceptPlans: boolean;
  bankTransferAcceptEvents: boolean;
  bankTransferRequireReceipt: boolean;
  /** Fragmento libre del admin que se añade al correo de bienvenida del alumno */
  welcomeEmailCustomBody: string;
  createdAt: Date;
  updatedAt: Date;
}
