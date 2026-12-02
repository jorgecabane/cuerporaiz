import { test, expect } from "@playwright/test";
import { seedTier1LiveClass, cleanupTier1LiveClasses } from "./helpers/cleanup";
import { NAV_GROUP_LABELS } from "../lib/domain/public-nav";

/** Página /horarios: calendario + "Acerca de las clases" + "Tu primera clase" (configurable). */
test.describe("Horarios", () => {
  test("el menú Practica → Horarios lleva a /horarios", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/catalogo");
    const nav = page.getByRole("navigation", { name: "Principal" });
    await nav.getByRole("button", { name: NAV_GROUP_LABELS.practice }).click();
    await nav.getByRole("link", { name: /^Horarios/ }).click();
    await page.waitForURL(/\/horarios$/);
    await expect(page.getByRole("heading", { level: 1, name: "Horarios" })).toBeVisible();
    await expect(page.getByRole("tablist", { name: "Seleccionar día" })).toBeVisible();
  });

  test("el admin configura 'Tu primera clase' y aparece en /horarios", async ({ page }) => {
    const tip = `Llega 10 minutos antes (e2e ${Date.now()})`;
    await page.goto("/panel/sitio?tab=primera-clase");
    const textarea = page.getByLabel(/antes de su primera clase/);
    const previous = await textarea.inputValue();
    await textarea.fill(`${tip}\nVen con ropa cómoda.`);
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("status")).toContainText("Guardado");

    await page.goto("/horarios");
    const section = page.getByRole("region", { name: "Tu primera clase" });
    await expect(section.getByText(tip)).toBeVisible();
    await expect(section.getByText("Ven con ropa cómoda.")).toBeVisible();

    // Restaura el estado previo.
    await page.goto("/panel/sitio?tab=primera-clase");
    await page.getByLabel(/antes de su primera clase/).fill(previous);
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("status")).toContainText("Guardado");
  });

  test("la semana parte el lunes y abre el próximo día con clases", async ({ page }) => {
    const title = `E2E Semana ${Date.now().toString(36)}`;
    const cls = await seedTier1LiveClass({ centerSlug: "e2e-test", title, daysFromNow: 2 });
    test.skip(!cls, "Sin DB");
    try {
      await page.goto("/horarios");
      const tabs = page.getByRole("tablist", { name: "Seleccionar día" }).getByRole("tab");
      await expect(tabs).toHaveCount(7);
      await expect(tabs.first()).toContainText("LUN", { ignoreCase: true });
      // Hay una clase en 2 días, así que el día seleccionado tiene clases (no "Sin clases").
      await expect(page.getByText("Sin clases este día.")).toHaveCount(0);
    } finally {
      await cleanupTier1LiveClasses([cls!.liveClassId]);
    }
  });

  test("planes: llevan a comprar en la tienda, sin columna lateral, y la política de cancelación es la del centro", async ({
    page,
  }) => {
    await page.goto("/horarios");
    await expect(page.getByText("Elige el tuyo")).toHaveCount(0);
    await expect(page.getByText(/Puedes cancelar hasta .* antes sin perder tu clase\./)).toBeVisible();
    const planes = page.getByRole("region", { name: "Planes" });
    await expect(planes).toBeVisible();
    await expect(planes.getByRole("link", { name: "Comprar" }).first()).toHaveAttribute("href", /^\/panel\/tienda\?plan=/);
    await expect(page.getByText(/MercadoPago/)).toHaveCount(1);
  });
});
