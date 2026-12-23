import type { Metadata } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { TimezoneProvider } from "@/components/providers/TimezoneProvider";
import { BrandingProvider } from "@/components/providers/BrandingProvider";
import { LayoutWithPanel } from "@/components/shared/LayoutWithPanel";
import DynamicTheme from "@/components/shared/DynamicTheme";
import { FooterServer } from "@/components/shared/FooterServer";
import { Toaster } from "@/components/ui/Toast";
import { getPublicNavLinks } from "@/lib/server/public-nav";
import { getPublicSiteBranding } from "@/lib/server/site-branding";
import { getPublicCenterTimezone } from "@/lib/datetime/center-timezone";
import { buildSiteMetadata } from "@/lib/seo/metadata";
import { isProductionEnv } from "@/lib/seo/urls";

const fontDisplay = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const fontSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export async function generateMetadata(): Promise<Metadata> {
  const [base, { centerName }] = await Promise.all([buildSiteMetadata({ path: "/" }), getPublicSiteBranding()]);
  return {
    ...base,
    keywords: ["yoga", "yoga online", "membresía yoga", centerName],
    robots: isProductionEnv() ? undefined : { index: false, follow: false },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [navLinks, branding, timezone] = await Promise.all([
    getPublicNavLinks(),
    getPublicSiteBranding(),
    getPublicCenterTimezone(),
  ]);

  return (
    <html lang="es">
      <body className={`${fontDisplay.variable} ${fontSans.variable}`}>
        <DynamicTheme />
        <TimezoneProvider value={timezone}>
        <BrandingProvider value={branding}>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-md focus:bg-[var(--color-primary)] focus:px-4 focus:py-2 focus:text-white"
        >
          Saltar al contenido principal
        </a>
        <LayoutWithPanel
          footer={<FooterServer navItems={navLinks} />}
          navLinks={navLinks}
        >
          {children}
        </LayoutWithPanel>
        </BrandingProvider>
        </TimezoneProvider>
        <Toaster />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
