"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { SiteConfig } from "@/lib/domain/site-config";
import { SanityImagePicker } from "@/components/panel/SanityImagePicker";

interface BrandingFormProps {
  config: SiteConfig | null;
}

const inputCls =
  "w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)]";
const labelCls = "block text-xs font-medium text-[var(--color-text)] mb-1";

export default function BrandingForm({ config }: BrandingFormProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [colorPrimary, setColorPrimary] = useState(config?.colorPrimary ?? "#2D3B2A");
  const [colorSecondary, setColorSecondary] = useState(config?.colorSecondary ?? "#B85C38");
  const [colorAccent, setColorAccent] = useState(config?.colorAccent ?? "#F5E6D3");
  const [heroImageUrl, setHeroImageUrl] = useState<string | null>(config?.heroImageUrl ?? null);
  const [heroOverlayEnabled, setHeroOverlayEnabled] = useState<boolean>(config?.heroOverlayEnabled ?? true);
  const [logoUrl, setLogoUrl] = useState<string | null>(config?.logoUrl ?? null);
  const [faviconUrl, setFaviconUrl] = useState<string | null>(config?.faviconUrl ?? null);
  const [logoLightUrl, setLogoLightUrl] = useState<string | null>(config?.logoLightUrl ?? null);
  const [markUrl, setMarkUrl] = useState<string | null>(config?.markUrl ?? null);
  const [logoIncludesName, setLogoIncludesName] = useState<boolean>(config?.logoIncludesName ?? false);
  const [heroEmphasisColor, setHeroEmphasisColor] = useState<string | null>(config?.heroEmphasisColor ?? null);
  const router = useRouter();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    setSuccess(false);

    const body: Record<string, string | boolean | null> = {};
    for (const key of [
      "heroEyebrow",
      "heroTitle",
      "heroSubtitle",
      "seoTitle",
      "footerTagline",
      "seoDescription",
      "headerNavLabelInPerson",
      "headerNavLabelOnline",
      "headerNavLabelContact",
    ]) {
      const val = (fd.get(key) as string)?.trim();
      body[key] = val || null;
    }
    body.heroImageUrl = heroImageUrl;
    body.heroOverlayEnabled = heroOverlayEnabled;
    body.logoUrl = logoUrl;
    body.faviconUrl = faviconUrl;
    body.logoLightUrl = logoLightUrl;
    body.markUrl = markUrl;
    body.logoIncludesName = logoIncludesName;
    body.heroEmphasisColor = heroEmphasisColor;
    body.colorPrimary = colorPrimary;
    body.colorSecondary = colorSecondary;
    body.colorAccent = colorAccent;

    startTransition(async () => {
      const res = await fetch("/api/panel/site-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Error al guardar");
      } else {
        setSuccess(true);
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Hero section */}
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-[var(--color-text)] mb-2">Hero</legend>
        <div>
          <label htmlFor="branding-heroEyebrow" className={labelCls}>
            Bajada (eyebrow)
          </label>
          <input
            id="branding-heroEyebrow"
            name="heroEyebrow"
            defaultValue={config?.heroEyebrow ?? ""}
            maxLength={100}
            placeholder="Ej: yoga con identidad"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="branding-heroTitle" className={labelCls}>
            Título
          </label>
          <textarea
            id="branding-heroTitle"
            name="heroTitle"
            rows={3}
            defaultValue={config?.heroTitle ?? ""}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="branding-heroSubtitle" className={labelCls}>
            Subtítulo
          </label>
          <input
            id="branding-heroSubtitle"
            name="heroSubtitle"
            defaultValue={config?.heroSubtitle ?? ""}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Imagen</label>
          <SanityImagePicker
            value={heroImageUrl}
            onChange={setHeroImageUrl}
            label="Imagen del hero"
            aspect="wide"
            imageKind="hero"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={heroOverlayEnabled}
            onChange={(e) => setHeroOverlayEnabled(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-primary)]"
          />
          <span className="text-sm text-[var(--color-text)]">
            Mostrar gradiente sobre la imagen
          </span>
        </label>
        <p className="text-xs text-[var(--color-text-muted)] -mt-2 ml-7">
          Mejora la legibilidad del texto. Desactiva si la imagen ya es oscura o si quieres que se vea
          tal cual.
        </p>
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={heroEmphasisColor !== null}
            onChange={(e) => setHeroEmphasisColor(e.target.checked ? "#F0C9B6" : null)}
            className="h-4 w-4 accent-[var(--color-primary)]"
          />
          <span className="text-sm text-[var(--color-text)]">
            Color distinto para las palabras en *cursiva* del título
          </span>
        </label>
        {heroEmphasisColor !== null && (
          <div className="ml-7 flex items-center gap-3">
            <input
              type="color"
              value={heroEmphasisColor}
              onChange={(e) => setHeroEmphasisColor(e.target.value)}
              aria-label="Color de las palabras en cursiva del título"
              className="h-9 w-10 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-border)] p-0.5"
            />
            <span className="text-sm text-[var(--color-text-muted)] font-mono">{heroEmphasisColor}</span>
          </div>
        )}
      </fieldset>

      {/* Logo */}
      <div>
        <label className={labelCls}>Logo</label>
        <SanityImagePicker
          value={logoUrl}
          onChange={setLogoUrl}
          label="Logo del centro"
          aspect="square"
          imageKind="logo"
        />
        <label className="mt-3 flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={logoIncludesName}
            onChange={(e) => setLogoIncludesName(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-primary)]"
          />
          <span className="text-sm text-[var(--color-text)]">
            El logo incluye el nombre del centro (se muestra solo, más grande)
          </span>
        </label>
      </div>

      {/* Logo claro + isotipo */}
      <div>
        <label className={labelCls}>Logo claro (opcional)</label>
        <p className="text-xs text-[var(--color-text-muted)] mb-2">
          Versión para fondos oscuros: el header sobre la portada y el pie de página. Si no la subes,
          se usa el logo normal.
        </p>
        <SanityImagePicker
          value={logoLightUrl}
          onChange={setLogoLightUrl}
          label="Logo claro"
          aspect="square"
          imageKind="logo"
        />
      </div>
      <div>
        <label className={labelCls}>Isotipo (opcional)</label>
        <p className="text-xs text-[var(--color-text-muted)] mb-2">
          Símbolo o monograma de la marca. Se muestra sobre el llamado a la acción, antes del pie de
          página.
        </p>
        <SanityImagePicker
          value={markUrl}
          onChange={setMarkUrl}
          label="Isotipo"
          aspect="square"
          imageKind="logo"
        />
      </div>
      <div>
        <label htmlFor="branding-footerTagline" className={labelCls}>
          Frase del pie de página (opcional)
        </label>
        <textarea
          id="branding-footerTagline"
          name="footerTagline"
          rows={2}
          maxLength={160}
          defaultValue={config?.footerTagline ?? ""}
          placeholder="Ej: me siento a mirar."
          className={inputCls}
        />
      </div>

      {/* Favicon */}
      <div>
        <label className={labelCls}>Favicon</label>
        <p className="text-xs text-[var(--color-text-muted)] mb-2">
          Imagen cuadrada, PNG o SVG. Mínimo recomendado <strong>256×256 px</strong>, ideal{" "}
          <strong>512×512 px</strong>. Se usará para la pestaña del navegador (32×32) y para iOS
          (180×180).
        </p>
        <SanityImagePicker
          value={faviconUrl}
          onChange={setFaviconUrl}
          label="Favicon del sitio"
          aspect="square"
          imageKind="favicon"
        />
      </div>

      {/* Header navigation labels */}
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-[var(--color-text)] mb-2">
          Cabecera del sitio
        </legend>
        <p className="text-xs text-[var(--color-text-muted)] -mt-2">
          Personaliza los textos del menú principal. Los enlaces (URLs) son fijos. Vacío usa el default.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="branding-navInPerson" className={labelCls}>
              Horarios
            </label>
            <input
              id="branding-navInPerson"
              name="headerNavLabelInPerson"
              defaultValue={config?.headerNavLabelInPerson ?? ""}
              maxLength={40}
              placeholder="Horarios"
              className={inputCls}
            />
            <p className="mt-1 text-[11px] font-mono text-[var(--color-text-muted)]">→ /#agenda</p>
          </div>
          <div>
            <label htmlFor="branding-navOnline" className={labelCls}>
              Biblioteca
            </label>
            <input
              id="branding-navOnline"
              name="headerNavLabelOnline"
              defaultValue={config?.headerNavLabelOnline ?? ""}
              maxLength={40}
              placeholder="Online"
              className={inputCls}
            />
            <p className="mt-1 text-[11px] font-mono text-[var(--color-text-muted)]">→ /catalogo</p>
          </div>
          <div>
            <label htmlFor="branding-navContact" className={labelCls}>
              Contacto
            </label>
            <input
              id="branding-navContact"
              name="headerNavLabelContact"
              defaultValue={config?.headerNavLabelContact ?? ""}
              maxLength={40}
              placeholder="Contacto"
              className={inputCls}
            />
            <p className="mt-1 text-[11px] font-mono text-[var(--color-text-muted)]">→ /#contacto</p>
          </div>
        </div>
      </fieldset>

      {/* Colors */}
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-[var(--color-text)] mb-2">Colores</legend>
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={colorPrimary}
            onChange={(e) => setColorPrimary(e.target.value)}
            aria-label="Color primario"
            className="h-9 w-10 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-border)] p-0.5"
          />
          <span className="text-sm text-[var(--color-text-muted)] font-mono">{colorPrimary}</span>
          <span className="text-xs text-[var(--color-text-muted)]">Primario</span>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={colorSecondary}
            onChange={(e) => setColorSecondary(e.target.value)}
            aria-label="Color secundario"
            className="h-9 w-10 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-border)] p-0.5"
          />
          <span className="text-sm text-[var(--color-text-muted)] font-mono">{colorSecondary}</span>
          <span className="text-xs text-[var(--color-text-muted)]">Secundario</span>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={colorAccent}
            onChange={(e) => setColorAccent(e.target.value)}
            aria-label="Color de acento"
            className="h-9 w-10 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-border)] p-0.5"
          />
          <span className="text-sm text-[var(--color-text-muted)] font-mono">{colorAccent}</span>
          <span className="text-xs text-[var(--color-text-muted)]">Acento</span>
        </div>
      </fieldset>

      {/* SEO */}
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-[var(--color-text)] mb-2">SEO</legend>
        <p className="text-xs text-[var(--color-text-muted)]">
          Aparece cuando alguien comparte tu sitio en WhatsApp, redes o buscadores. Si dejas los
          campos vacíos, usamos el título y la descripción por defecto.
        </p>
        <div>
          <label htmlFor="branding-seoTitle" className={labelCls}>
            Título SEO
          </label>
          <input
            id="branding-seoTitle"
            name="seoTitle"
            defaultValue={config?.seoTitle ?? ""}
            maxLength={120}
            placeholder="Ej: Estudio Luz — yoga presencial y online"
            className={inputCls}
          />
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">Recomendado: 50-60 caracteres.</p>
        </div>
        <div>
          <label htmlFor="branding-seoDescription" className={labelCls}>
            Descripción SEO
          </label>
          <textarea
            id="branding-seoDescription"
            name="seoDescription"
            defaultValue={config?.seoDescription ?? ""}
            maxLength={300}
            rows={3}
            placeholder="Resumí en 1-2 frases qué ofrece tu centro, dónde y a quién."
            className={inputCls}
          />
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">Recomendado: 110-160 caracteres.</p>
        </div>
      </fieldset>

      {error && <p className="text-xs text-[var(--color-error,#dc2626)]">{error}</p>}
      {success && <p className="text-xs text-green-600">Cambios guardados</p>}

      <button
        type="submit"
        disabled={isPending}
        className="text-sm px-4 py-1.5 rounded-[var(--radius-md)] bg-[var(--color-primary)] text-white hover:opacity-90 disabled:opacity-50"
      >
        {isPending ? "Guardando..." : "Guardar cambios"}
      </button>
    </form>
  );
}
