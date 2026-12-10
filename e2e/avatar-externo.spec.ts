import { test, expect } from "@playwright/test";
import { setUserImageUrl } from "./helpers/cleanup";

/**
 * La foto de quien entra con Google viene de lh3.googleusercontent.com, que no está en
 * images.remotePatterns: si el avatar del header pasa por el optimizador de next/image,
 * se ve como imagen rota. Tiene que usar la URL original (unoptimized).
 */
const ADMIN = process.env.E2E_USER_EMAIL ?? "admin@e2e.test";
const GOOGLE_PHOTO = "https://lh3.googleusercontent.com/a/e2e-avatar=s96-c";

test("el avatar del header usa la foto original (Google), no el optimizador", async ({ page }) => {
  const previous = await setUserImageUrl(ADMIN, GOOGLE_PHOTO);
  test.skip(previous === undefined, "Sin DB");
  try {
    await page.goto("/panel");
    const avatar = page.locator(`header img[src="${GOOGLE_PHOTO}"]`);
    await expect(avatar).toHaveCount(1, { timeout: 15000 });
    await expect(page.locator('header img[src*="/_next/image"]')).toHaveCount(0);
  } finally {
    await setUserImageUrl(ADMIN, previous ?? null);
  }
});
