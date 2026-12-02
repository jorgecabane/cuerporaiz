"use client";

import { useTransition, useState } from "react";
import { updateCenterPolicies, updateTrialPrice } from "./actions";
import type { Center } from "@/lib/domain";
import {
  PolicyAnticipationFields,
  parsePolicyMinutesFromForm,
} from "@/components/panel/config/PolicyAnticipationFields";
import {
  MAX_BOOK_BEFORE_MINUTES,
  MAX_CANCEL_BEFORE_MINUTES,
  MAX_PLAN_EXPIRING_NOTICE_DAYS,
  MIN_PLAN_EXPIRING_NOTICE_DAYS,
} from "@/lib/domain/center-policy";
import { LIVE_MODALITY_LABELS, type LiveModalityLabel } from "@/lib/domain/store-plans";

type Props = { center: Center; trialPriceCents: number };

export function PoliticasForm({ center, trialPriceCents }: Props) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      action={(formData) => {
        setError(null);
        const cancelBeforeMinutes = parsePolicyMinutesFromForm(formData, "cancelBefore");
        const maxNoShowsPerMonth = formData.get("maxNoShowsPerMonth");
        const bookBeforeMinutes = parsePolicyMinutesFromForm(formData, "bookBefore");
        const notifyWhenSlotFreed = formData.get("notifyWhenSlotFreed") === "on";
        const instructorCanReserveForStudent = formData.get("instructorCanReserveForStudent") === "on";
        const allowTrialClassPerPerson = formData.get("allowTrialClassPerPerson") === "on";
        const showClassRosterToStudents = formData.get("showClassRosterToStudents") === "on";
        const planExpiringNoticeDays = formData.get("planExpiringNoticeDays");
        const liveModalityLabel = formData.get("liveModalityLabel");
        const calendarStartHour = formData.get("calendarStartHour");
        const calendarEndHour = formData.get("calendarEndHour");
        const defaultClassDurationMinutes = formData.get("defaultClassDurationMinutes");
        const welcomeEmailCustomBody = formData.get("welcomeEmailCustomBody");
        const trialPrice = Number(formData.get("trialPriceCents") ?? 0);

        startTransition(async () => {
          const result = await updateCenterPolicies(center.id, {
            cancelBeforeMinutes,
            maxNoShowsPerMonth: maxNoShowsPerMonth != null ? Number(maxNoShowsPerMonth) : undefined,
            bookBeforeMinutes,
            notifyWhenSlotFreed,
            instructorCanReserveForStudent,
            allowTrialClassPerPerson,
            showClassRosterToStudents,
            planExpiringNoticeDays: planExpiringNoticeDays ? Number(planExpiringNoticeDays) : undefined,
            liveModalityLabel:
              typeof liveModalityLabel === "string" ? (liveModalityLabel as LiveModalityLabel) : undefined,
            calendarStartHour: calendarStartHour != null ? Number(calendarStartHour) : undefined,
            calendarEndHour: calendarEndHour != null ? Number(calendarEndHour) : undefined,
            defaultClassDurationMinutes: defaultClassDurationMinutes != null ? Number(defaultClassDurationMinutes) : undefined,
            welcomeEmailCustomBody: typeof welcomeEmailCustomBody === "string" ? welcomeEmailCustomBody : undefined,
          });
          if (result.error) return setError(result.error);
          if (trialPrice !== trialPriceCents) {
            const trial = await updateTrialPrice(center.id, trialPrice);
            if (trial.error) setError(trial.error);
          }
        });
      }}
      className="space-y-6"
    >
      <div className="grid gap-4 sm:grid-cols-1">
        <PolicyAnticipationFields
          key={`cancel-${center.updatedAt.toISOString()}`}
          namePrefix="cancelBefore"
          initialMinutes={center.cancelBeforeMinutes}
          maxMinutes={MAX_CANCEL_BEFORE_MINUTES}
          label="Anticipación para cancelar sin consumir clase"
          description="El alumno puede cancelar sin que se descuente una clase si lo hace con al menos este tiempo antes del inicio."
        />
        <PolicyAnticipationFields
          key={`book-${center.updatedAt.toISOString()}`}
          namePrefix="bookBefore"
          initialMinutes={center.bookBeforeMinutes}
          maxMinutes={MAX_BOOK_BEFORE_MINUTES}
          label="Ventana mínima para reservar"
          description="Solo se puede reservar si quedan al menos este tiempo hasta el inicio de la clase (anticipación mínima)."
        />
        <div>
          <label htmlFor="maxNoShowsPerMonth" className="block text-sm font-medium text-[var(--color-text)] mb-1">
            No-shows máximos por mes (antes de advertencia/bloqueo)
          </label>
          <input
            id="maxNoShowsPerMonth"
            name="maxNoShowsPerMonth"
            type="number"
            min={0}
            max={31}
            defaultValue={center.maxNoShowsPerMonth ?? 2}
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            id="notifyWhenSlotFreed"
            name="notifyWhenSlotFreed"
            type="checkbox"
            defaultChecked={center.notifyWhenSlotFreed}
            className="rounded border-[var(--color-border)]"
          />
          <label htmlFor="notifyWhenSlotFreed" className="text-sm text-[var(--color-text)]">
            Avisar cuando se libere un cupo
          </label>
        </div>
        <div>
          <label htmlFor="planExpiringNoticeDays" className="block text-sm font-medium text-[var(--color-text)] mb-1">
            Avisar que un plan vence pronto (días antes)
          </label>
          <input
            id="planExpiringNoticeDays"
            name="planExpiringNoticeDays"
            type="number"
            min={MIN_PLAN_EXPIRING_NOTICE_DAYS}
            max={MAX_PLAN_EXPIRING_NOTICE_DAYS}
            defaultValue={center.planExpiringNoticeDays}
            aria-describedby="planExpiringNoticeDays-help"
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]"
          />
          <p id="planExpiringNoticeDays-help" className="mt-1 text-xs text-[var(--color-text-muted)]">
            El alumno ve &quot;Vence pronto&quot; en su plan y recibe un correo con esta anticipación.
          </p>
        </div>
        <div>
          <label htmlFor="liveModalityLabel" className="block text-sm font-medium text-[var(--color-text)] mb-1">
            Modalidad de tus clases con profe
          </label>
          <select
            id="liveModalityLabel"
            name="liveModalityLabel"
            defaultValue={center.liveModalityLabel}
            aria-describedby="liveModalityLabel-help"
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]"
          >
            {Object.entries(LIVE_MODALITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <p id="liveModalityLabel-help" className="mt-1 text-xs text-[var(--color-text-muted)]">
            Así se muestran tus planes en la tienda (por ejemplo, &quot;Presencial&quot;).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            id="instructorCanReserveForStudent"
            name="instructorCanReserveForStudent"
            type="checkbox"
            defaultChecked={center.instructorCanReserveForStudent}
            className="rounded border-[var(--color-border)]"
          />
          <label htmlFor="instructorCanReserveForStudent" className="text-sm text-[var(--color-text)]">
            El profesor puede reservar en nombre de un estudiante
          </label>
        </div>
        <div className="flex items-center gap-2">
          <input
            id="allowTrialClassPerPerson"
            name="allowTrialClassPerPerson"
            type="checkbox"
            defaultChecked={center.allowTrialClassPerPerson}
            className="rounded border-[var(--color-border)]"
          />
          <label htmlFor="allowTrialClassPerPerson" className="text-sm text-[var(--color-text)]">
            Permitir una clase de prueba por persona
          </label>
        </div>
        <div>
          <label htmlFor="trialPriceCents" className="block text-sm font-medium text-[var(--color-text)] mb-1">
            Precio de la clase de prueba (CLP)
          </label>
          <input
            id="trialPriceCents"
            name="trialPriceCents"
            type="number"
            min={0}
            step={1}
            defaultValue={trialPriceCents}
            aria-describedby="trialPriceCents-help"
            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]"
          />
          <p id="trialPriceCents-help" className="mt-1 text-xs text-[var(--color-text-muted)]">
            0 = gratis. Con precio, se vende como un plan de 1 clase en &quot;Sin compromiso&quot;, solo para quien
            viene por primera vez, con 30 días para usarla.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            id="showClassRosterToStudents"
            name="showClassRosterToStudents"
            type="checkbox"
            defaultChecked={center.showClassRosterToStudents}
            className="rounded border-[var(--color-border)]"
          />
          <label htmlFor="showClassRosterToStudents" className="text-sm text-[var(--color-text)]">
            Mostrar a los alumnos quién más está registrado en la clase
          </label>
        </div>
        <p className="text-xs text-[var(--color-text-muted)] -mt-2">
          Los alumnos verán el nombre y la foto de perfil de quienes ya tienen un cupo confirmado en la misma clase.
        </p>
      </div>

      {/* Preferencias del calendario */}
      <div className="border-t border-[var(--color-border)] pt-6 mt-6">
        <h2 className="text-base font-semibold text-[var(--color-text)] mb-4">Preferencias del calendario</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="defaultClassDurationMinutes" className="block text-sm font-medium text-[var(--color-text)] mb-1">
              Duración por defecto de clases (minutos)
            </label>
            <input
              id="defaultClassDurationMinutes"
              name="defaultClassDurationMinutes"
              type="number"
              min={15}
              max={240}
              step={5}
              defaultValue={center.defaultClassDurationMinutes ?? 60}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]"
            />
          </div>
          <div>
            <label htmlFor="calendarStartHour" className="block text-sm font-medium text-[var(--color-text)] mb-1">
              Hora de inicio del calendario
            </label>
            <input
              id="calendarStartHour"
              name="calendarStartHour"
              type="number"
              min={0}
              max={12}
              defaultValue={center.calendarStartHour ?? 7}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]"
            />
          </div>
          <div>
            <label htmlFor="calendarEndHour" className="block text-sm font-medium text-[var(--color-text)] mb-1">
              Hora de fin del calendario
            </label>
            <input
              id="calendarEndHour"
              name="calendarEndHour"
              type="number"
              min={12}
              max={24}
              defaultValue={center.calendarEndHour ?? 22}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]"
            />
          </div>
        </div>
      </div>

      <WelcomeEmailFragmentField
        initialValue={center.welcomeEmailCustomBody ?? ""}
        key={`welcome-${center.updatedAt.toISOString()}`}
      />

      {error && <p className="text-sm text-[var(--color-error)]">{error}</p>}
      <button
        type="submit"
        disabled={isPending}
        className="rounded-[var(--radius-md)] bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
      >
        {isPending ? "Guardando…" : "Guardar configuración"}
      </button>
    </form>
  );
}

const WELCOME_EMAIL_MAX = 1000;

function WelcomeEmailFragmentField({ initialValue }: { initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  const remaining = WELCOME_EMAIL_MAX - value.length;
  return (
    <div className="border-t border-[var(--color-border)] pt-6 mt-6">
      <h2 className="text-base font-semibold text-[var(--color-text)] mb-1">
        Correo de bienvenida
      </h2>
      <p className="text-sm text-[var(--color-text-muted)] mb-3">
        Texto opcional que se agrega al correo que reciben los alumnos al registrarse.
        Útil para enviar recordatorios o tips personalizados del centro.
      </p>
      <label htmlFor="welcomeEmailCustomBody" className="sr-only">
        Mensaje personalizado
      </label>
      <textarea
        id="welcomeEmailCustomBody"
        name="welcomeEmailCustomBody"
        rows={4}
        maxLength={WELCOME_EMAIL_MAX}
        placeholder="Ej: Recuerda traer tu propia esterilla y una toalla a tu primera clase."
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]"
      />
      <p className="mt-1 text-xs text-[var(--color-text-muted)]">
        {remaining} caracteres disponibles. Se muestra como texto plano (los saltos
        de línea se conservan).
      </p>
    </div>
  );
}
