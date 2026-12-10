import { test, expect, type APIRequestContext } from "@playwright/test";
import {
  ensureTier2DedicatedStudent,
  seedTier1UserPlanForExistingUser,
  cleanupTier1UsersByEmailPrefix,
  removeTrialPlan,
  cleanupPlans,
} from "./helpers/cleanup";

/**
 * Clase de prueba pagada. Cambia el precio de la prueba de TODO el centro e2e,
 * por eso es *.exclusive.spec.ts: corre solo, después del resto (ver playwright.config.ts).
 */
const CENTER = "e2e-test";
const PREFIX = "trial-runner-";
const EMAIL = `${PREFIX}${Date.now().toString(36)}@e2e.test`;
const PASSWORD = "TrialRunner1234";
// Alumno "con historial": ya tuvo un plan, así que no le corresponde la prueba.
const VETERAN = `${PREFIX}veteran-${Date.now().toString(36)}@e2e.test`;

async function loginAs(
  playwright: typeof import("@playwright/test")["request"],
  baseURL: string,
  email = EMAIL,
) {
  const req = await playwright.newContext({ baseURL });
  const { csrfToken } = await (await req.get("/api/auth/csrf")).json();
  const res = await req.post("/api/auth/callback/credentials", {
    form: { csrfToken, email, password: PASSWORD, centerId: CENTER, json: "true" },
    maxRedirects: 0,
  });
  if (![200, 302].includes(res.status())) throw new Error(`Login falló: ${res.status()}`);
  return req;
}

async function setTrialPriceInUi(page: import("@playwright/test").Page, price: string) {
  await page.goto("/panel/configuracion");
  await page.getByLabel("Precio de la clase de prueba (CLP)").fill(price);
  await page.getByRole("button", { name: "Guardar configuración" }).click();
  await expect(page.getByRole("button", { name: "Guardar configuración" })).toBeEnabled({ timeout: 15000 });
}

test.describe.configure({ mode: "serial" });

test.describe("Clase de prueba pagada", () => {
  let student: APIRequestContext;
  let veteran: APIRequestContext;

  test.beforeAll(async ({ playwright, baseURL }) => {
    await removeTrialPlan(CENTER);
    await ensureTier2DedicatedStudent({ centerSlug: CENTER, email: EMAIL, password: PASSWORD });
    await ensureTier2DedicatedStudent({ centerSlug: CENTER, email: VETERAN, password: PASSWORD });
    await seedTier1UserPlanForExistingUser({ centerSlug: CENTER, userEmail: VETERAN, planName: `E2E Trial veterano ${Date.now()}` });
    student = await loginAs(playwright.request, baseURL ?? "http://localhost:3001");
    veteran = await loginAs(playwright.request, baseURL ?? "http://localhost:3001", VETERAN);
  });

  test.afterAll(async () => {
    await student?.dispose();
    await veteran?.dispose();
    await removeTrialPlan(CENTER);
    await cleanupTier1UsersByEmailPrefix(PREFIX);
    await cleanupPlans("E2E Trial veterano");
  });

  test("E1: el admin pone precio y /horarios la muestra en 'Sin compromiso' sin decir gratis", async ({ page }) => {
    await setTrialPriceInUi(page, "5000");
    await page.goto("/horarios");
    const planes = page.getByRole("region", { name: "Planes" });
    await expect(planes.getByRole("heading", { name: "Clase de prueba" })).toBeVisible();
    await expect(planes.getByText("$5.000").first()).toBeVisible();
    // "Comprar" de la tarjeta lleva a la tienda con el plan de prueba. ("Tu primera clase" solo
    // aparece si el centro configuró los tips, así que no se usa acá.)
    const card = planes.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Clase de prueba" }) });
    await expect(card.getByRole("link", { name: "Comprar" })).toHaveAttribute("href", /^\/panel\/tienda\?plan=/);
    await expect(page.getByText(/clase de prueba gratis|sin costo/i)).toHaveCount(0);
  });

  test("E2 + K: el alumno nuevo la ve y la puede comprar; el que ya tuvo un plan no", async () => {
    // Recién llegado: el panel le muestra su clase de prueba con el precio.
    const studentHome = await (await student.get("/panel")).text();
    expect(studentHome).toContain("Tu primera clase de prueba cuesta $5.000.");
    const veteranHome = await (await veteran.get("/panel")).text();
    expect(veteranHome).not.toContain("Tu primera clase de prueba");

    const studentStore = await (await student.get("/panel/tienda")).text();
    expect(studentStore).toContain("Clase de prueba");
    const cta = await (await student.get("/api/reservations/can-show-trial-cta")).json();
    expect(cta.trialCta).toMatchObject({ kind: "buy", amountCents: 5000 });

    // La regla de "primera vez" la deja pasar. (En e2e MercadoPago puede rechazar la preferencia
    // después de crear la orden; eso es del entorno, no de la regla.)
    const buy = await student.post("/api/checkout", { data: { planId: cta.trialCta.planId } });
    const buyBody = await buy.json();
    expect(buyBody.message ?? "").not.toBe("La clase de prueba es solo para tu primera vez en el centro.");

    const veteranBuy = await veteran.post("/api/checkout", { data: { planId: cta.trialCta.planId } });
    expect(veteranBuy.status()).toBeGreaterThanOrEqual(400);
    expect((await veteranBuy.json()).message).toBe("La clase de prueba es solo para tu primera vez en el centro.");

    const veteranStore = await (await veteran.get("/panel/tienda")).text();
    expect(veteranStore).not.toContain("Clase de prueba");
  });

  test("E3: el admin vuelve a 0 y la prueba vuelve a ser gratis", async ({ page }) => {
    await setTrialPriceInUi(page, "0");
    await page.goto("/horarios");
    await expect(page.getByRole("region", { name: "Planes" }).getByRole("heading", { name: "Clase de prueba" })).toHaveCount(0);
    const cta = await (await student.get("/api/reservations/can-show-trial-cta")).json();
    expect(cta.trialCta?.kind ?? null).not.toBe("buy");
  });
});
