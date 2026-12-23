"use client";

import { createContext, useContext, type ReactNode } from "react";
import { SITE_NAME } from "@/lib/constants/copy";
import type { SiteBranding } from "@/lib/server/site-branding";

const BrandingContext = createContext<SiteBranding>({
  logoUrl: null,
  logoIncludesName: false,
  logoLightUrl: null,
  supportEmail: null,
  centerName: SITE_NAME,
});

/** Marca del centro público (nombre, logos, correo) para client components. Wired en app/layout.tsx. */
export function BrandingProvider({ value, children }: { value: SiteBranding; children: ReactNode }) {
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export function useBranding(): SiteBranding {
  return useContext(BrandingContext);
}
