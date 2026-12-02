"use client";

import { useState, useEffect, useTransition } from "react";
import { ChevronUp, ChevronDown, Pencil } from "lucide-react";
import SectionItemsEditor from "./SectionItemsEditor";
import LibraryHeroEditor from "./LibraryHeroEditor";
import type { SiteConfig } from "@/lib/domain/site-config";

const SECTION_LABELS: Record<string, string> = {
  hero: "Hero / Portada",
  about: "Propuesta",
  "how-it-works": "Cómo funciona",
  schedule: "Agenda / Horarios",
  plans: "Planes",
  "on-demand": "Biblioteca virtual",
  events: "Próximos eventos",
  disciplines: "Disciplinas",
  team: "Equipo",
  testimonials: "Testimonios",
  cta: "Llamado a la acción",
  contact: "Contacto",
  faq: "Preguntas frecuentes",
  gallery: "Galería (fotos de Sobre mí)",
  playlist: "Playlist (Spotify)",
  newsletter: "Newsletter del blog",
};

/** Sections con sub-items repetibles (team, testimonios, etc.) */
const HAS_ITEMS_SECTIONS = new Set(["team", "testimonials", "about", "how-it-works", "cta", "faq", "playlist"]);
/** Sections con un editor especial: hero singleton (on-demand combina título + subtítulo + hero). */
const HAS_HERO_EDITOR_SECTIONS = new Set(["on-demand"]);
/** Sections que muestran botón expandible (suma items + hero editors). */
const HAS_EXPANDABLE_EDITOR = new Set([...HAS_ITEMS_SECTIONS, ...HAS_HERO_EDITOR_SECTIONS]);

/** Sections donde el título/subtítulo se editan inline con el lápiz. */
const HAS_TITLE_SECTIONS = new Set([
  "about", "how-it-works", "schedule", "plans", "on-demand", "events",
  "disciplines", "team", "testimonials", "cta", "faq", "gallery", "playlist", "newsletter",
]);

/** Opciones de estilo por sección: se editan junto al título. "" = default del componente. */
const STYLE_OPTIONS: Record<string, { field: "background" | "layout"; label: string; options: { value: string; label: string }[] }> = {
  testimonials: { field: "background", label: "Fondo", options: [
    { value: "", label: "Por defecto (primario)" }, { value: "primary", label: "Color primario" }, { value: "secondary", label: "Color secundario" },
  ] },
  cta: { field: "background", label: "Fondo", options: [
    { value: "", label: "Por defecto (secundario)" }, { value: "primary", label: "Color primario" }, { value: "secondary", label: "Color secundario" },
  ] },
  gallery: { field: "layout", label: "Diseño", options: [
    { value: "", label: "Grilla de 6 fotos (por defecto)" }, { value: "staggered", label: "3 fotos escalonadas" },
  ] },
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm text-[var(--color-text)]";

type Section = {
  id: string;
  sectionKey: string;
  visible: boolean;
  sortOrder: number;
  title: string | null;
  subtitle: string | null;
  background: string | null;
  layout: string | null;
  items: unknown[];
};

export default function SectionsManager({ siteConfig }: { siteConfig: SiteConfig | null }) {
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [titleForm, setTitleForm] = useState({ title: "", subtitle: "", style: "" });
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    fetch("/api/panel/site-sections")
      .then((res) => res.json())
      .then((data) => setSections(data))
      .catch(() => setError("Error al cargar las secciones"))
      .finally(() => setLoading(false));
  }, []);

  function toggleVisible(section: Section) {
    const newValue = !section.visible;
    setSections((prev) =>
      prev.map((s) => (s.id === section.id ? { ...s, visible: newValue } : s))
    );
    setError(null);

    startTransition(async () => {
      const res = await fetch(`/api/panel/site-sections/${section.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visible: newValue }),
      });
      if (!res.ok) {
        setSections((prev) =>
          prev.map((s) => (s.id === section.id ? { ...s, visible: !newValue } : s))
        );
        setError("Error al guardar el cambio");
      }
    });
  }

  function reorder(index: number, direction: "up" | "down") {
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= sections.length) return;

    const updated = [...sections];
    [updated[index], updated[swapIndex]] = [updated[swapIndex]!, updated[index]!];
    setSections(updated);
    setError(null);

    startTransition(async () => {
      const res = await fetch("/api/panel/site-sections/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: updated.map((s) => s.id) }),
      });
      if (!res.ok) {
        setSections(sections);
        setError("Error al reordenar las secciones");
      }
    });
  }

  function startEditTitle(section: Section) {
    setEditingTitleId(section.id);
    const styleField = STYLE_OPTIONS[section.sectionKey]?.field;
    setTitleForm({
      title: section.title ?? "",
      subtitle: section.subtitle ?? "",
      style: (styleField && section[styleField]) ?? "",
    });
  }

  function saveTitle(sectionId: string, sectionKey: string) {
    setError(null);
    const styleField = STYLE_OPTIONS[sectionKey]?.field;
    const style = styleField ? { [styleField]: titleForm.style || null } : {};
    startTransition(async () => {
      const res = await fetch(`/api/panel/site-sections/${sectionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: titleForm.title || null,
          subtitle: titleForm.subtitle || null,
          ...style,
        }),
      });
      if (!res.ok) {
        setError("Error al guardar");
        return;
      }
      setSections((prev) =>
        prev.map((s) =>
          s.id === sectionId
            ? { ...s, title: titleForm.title || null, subtitle: titleForm.subtitle || null, ...style }
            : s
        )
      );
      setEditingTitleId(null);
    });
  }

  if (loading) {
    return (
      <div className="space-y-2 animate-pulse">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 bg-[var(--color-surface)]">
              <div className="h-5 w-9 rounded-full bg-[var(--color-border)]/40 shrink-0" />
              <div className="h-3.5 flex-1 max-w-[160px] rounded bg-[var(--color-border)]/40" />
              <div className="ml-auto h-4 w-4 rounded bg-[var(--color-border)]/30" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {sections.map((section, index) => (
        <div key={section.id} className="border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden">
          {/* Header row */}
          <div className="flex items-center gap-3 px-4 py-3 bg-[var(--color-surface)]">
            {/* Reorder buttons */}
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                aria-label="Mover arriba"
                disabled={index === 0 || isPending}
                onClick={() => reorder(index, "up")}
                className="p-0.5 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronUp size={14} />
              </button>
              <button
                type="button"
                aria-label="Mover abajo"
                disabled={index === sections.length - 1 || isPending}
                onClick={() => reorder(index, "down")}
                className="p-0.5 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronDown size={14} />
              </button>
            </div>

            {/* Label + current title/subtitle preview */}
            <div className="flex-1 min-w-0">
              <span className="text-sm font-medium text-[var(--color-text)]">
                {SECTION_LABELS[section.sectionKey] ?? section.sectionKey}
              </span>
              {section.title && (
                <span className="ml-2 text-xs text-[var(--color-text-muted)] truncate">
                  — {section.title}
                </span>
              )}
            </div>

            {/* Edit title button */}
            {section.sectionKey === "hero" ? (
              <a
                href="?tab=branding"
                className="text-xs text-[var(--color-primary)] hover:underline"
              >
                Editar en Marca
              </a>
            ) : HAS_TITLE_SECTIONS.has(section.sectionKey) ? (
              <button
                type="button"
                onClick={() => startEditTitle(section)}
                className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-primary)]"
                title="Editar título, subtítulo y estilo"
              >
                <Pencil size={14} />
              </button>
            ) : null}

            {/* Edit items / hero editor button */}
            {HAS_EXPANDABLE_EDITOR.has(section.sectionKey) && (
              <button
                type="button"
                onClick={() => setExpandedId((prev) => (prev === section.id ? null : section.id))}
                className="text-xs text-[var(--color-primary)] hover:underline"
              >
                {expandedId === section.id ? "Cerrar" : "Editar contenido"}
              </button>
            )}

            {/* Visible toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={section.visible}
              disabled={isPending}
              onClick={() => toggleVisible(section)}
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${
                section.visible ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
              } disabled:opacity-50`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform duration-200 mt-0.5 ${
                  section.visible ? "translate-x-4 ml-0.5" : "translate-x-0 ml-0.5"
                }`}
              />
            </button>
          </div>

          {/* Inline title/subtitle editor */}
          {editingTitleId === section.id && (
            <div className="border-t border-[var(--color-border)] px-4 py-3 bg-[var(--color-surface)] space-y-2">
              <div>
                <label className="block text-xs text-[var(--color-text-muted)] mb-1">Título de la sección</label>
                <input
                  type="text"
                  value={titleForm.title}
                  onChange={(e) => setTitleForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Ej: Reserva tu lugar"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--color-text-muted)] mb-1">Subtítulo / overline</label>
                <input
                  type="text"
                  value={titleForm.subtitle}
                  onChange={(e) => setTitleForm((f) => ({ ...f, subtitle: e.target.value }))}
                  placeholder="Ej: Presencial — Providencia"
                  className={INPUT_CLASS}
                />
              </div>
              {STYLE_OPTIONS[section.sectionKey] && (
                <div>
                  <label htmlFor={`section-style-${section.id}`} className="block text-xs text-[var(--color-text-muted)] mb-1">
                    {STYLE_OPTIONS[section.sectionKey]!.label}
                  </label>
                  <select
                    id={`section-style-${section.id}`}
                    value={titleForm.style}
                    onChange={(e) => setTitleForm((f) => ({ ...f, style: e.target.value }))}
                    className={INPUT_CLASS}
                  >
                    {STYLE_OPTIONS[section.sectionKey]!.options.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setEditingTitleId(null)}
                  className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => saveTitle(section.id, section.sectionKey)}
                  className="text-xs font-medium text-white bg-[var(--color-primary)] px-3 py-1 rounded-[var(--radius-md)] disabled:opacity-50"
                >
                  Guardar
                </button>
              </div>
            </div>
          )}

          {/* Expanded editor: items repetibles o hero singleton (on-demand) */}
          {expandedId === section.id && (
            <div className="border-t border-[var(--color-border)] px-4 py-4">
              {HAS_HERO_EDITOR_SECTIONS.has(section.sectionKey) ? (
                <LibraryHeroEditor config={siteConfig} />
              ) : (
                <SectionItemsEditor sectionId={section.id} sectionKey={section.sectionKey} />
              )}
            </div>
          )}
        </div>
      ))}

      {error && <p className="text-xs text-[var(--color-error,#dc2626)]">{error}</p>}
    </div>
  );
}
