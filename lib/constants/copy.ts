/**
 * Copy y textos de la marca (referencia: docs/PROJECT_CONTEXT.md)
 * Principio: nunca sonar a carrito. La experiencia primero.
 */

import { buildPublicNav, type NavItem } from "@/lib/domain/public-nav";

/** Nombre de respaldo si no se puede leer el centro de la DB. Se configura por deploy. */
export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Centro";

/** Menú por defecto (sin centro configurado): solo lo que siempre existe. */
export const DEFAULT_NAV: NavItem[] = buildPublicNav({ aboutLabel: null, faqEnabled: false, blogLabel: null });

export const CTAS = {
  comenzarPractica: "Comenzar a practicar",
  verOpciones: "Ver opciones",
  sumarmeMembresia: "Sumarme",
  accederContenido: "Acceder al contenido",
  hablemos: "Hablemos",
  clasePrueba: "Agenda una clase de prueba",
  entrar: "Entrar",
  miCuenta: "Mi cuenta",
} as const;
