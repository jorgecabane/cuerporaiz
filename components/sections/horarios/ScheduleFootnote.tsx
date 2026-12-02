/** Bajo el calendario: la política de cancelación del centro (Configuración → cancelBeforeMinutes). */
export function ScheduleFootnote({ cancelWindow }: { cancelWindow: string }) {
  return (
    <p className="mt-[var(--space-8)] border-t border-[var(--color-border)] pt-[var(--space-6)] text-sm text-[var(--color-text-muted)]">
      Puedes cancelar hasta {cancelWindow} antes sin perder tu clase.
    </p>
  );
}
