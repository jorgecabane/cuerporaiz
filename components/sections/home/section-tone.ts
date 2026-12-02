import type { CSSProperties } from "react";
import type { SectionBackground } from "@/lib/domain/site-config";

/**
 * Variables CSS de una sección de fondo oscuro con color de marca:
 * --section-bg (fondo) y --section-accent (acentos: autor, comillas).
 * Sobre el primario el acento es el secundario; sobre el secundario, blanco.
 */
export function sectionToneStyle(background: SectionBackground): CSSProperties {
  return {
    "--section-bg": `var(--color-${background})`,
    "--section-accent": background === "primary" ? "var(--color-secondary)" : "rgba(255, 255, 255, 0.85)",
  } as CSSProperties;
}
