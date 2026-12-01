import { test, expect, type APIRequestContext } from "@playwright/test";
import {
  ensureTier2DedicatedStudent,
  seedTier1LiveClass,
  cleanupTier1LiveClasses,
  cleanupPlans,
  seedPeriodLimitedPlanForUser,
  createStorePlan,
  getPlanMaxPerMonth,
  setCenterLiveModalityLabel,
  getUserPlanFreezes,
} from "./helpers/cleanup";

/**
 * Planes trimestrales: tope mensual al reservar, switch Mensual/Trimestral en la
 * tienda, sección "Sin compromiso" y etiqueta de modalidad configurable.
 * Usa un alumno dedicado para no chocar con otros specs que reservan en paralelo.
 */
const CENTER = "e2e-test";
const EMAIL = "limits-runner@e2e.test";
const PASSWORD = "LimitsRunner1234";
const run = Date.now().toString(36);
const PREFIX = `E2E Trim ${run}`;

test.describe("Planes trimestrales — tope mensual", () => {
  let req: APIRequestContext;
  const classIds: string[] = [];

  test.beforeAll(async ({ playwright, baseURL }) => {
    await ensureTier2DedicatedStudent({ centerSlug: CENTER, email: EMAIL, password: PASSWORD });
    req = await playwright.request.newContext({ baseURL: baseURL ?? "http://localhost:3001" });
    const { csrfToken } = await (await req.get("/api/auth/csrf")).json();
    const login = await req.post("/api/auth/callback/credentials", {
      form: { csrfToken, email: EMAIL, password: PASSWORD, centerId: CENTER, json: "true" },
      maxRedirects: 0,
    });
    if (![200, 302].includes(login.status())) throw new Error(`Login falló: ${login.status()}`);
  });

  test.afterAll(async () => {
    await cleanupTier1LiveClasses(classIds);
    await cleanupPlans(PREFIX);
    await req?.dispose();
  });

  test("E1/E2: con tope 2 por mes, la 3ª del mes se rechaza y la del mes siguiente entra", async () => {
    const seeded = await seedPeriodLimitedPlanForUser({
      centerSlug: CENTER,
      userEmail: EMAIL,
      planName: `${PREFIX} 2 al mes`,
      validityPeriod: "QUARTERLY",
      maxReservations: 6,
      maxReservationsPerMonth: 2,
    });
    test.skip(!seeded, "Sin DB");

    const seed = async (daysFromNow: number) => {
      const c = await seedTier1LiveClass({ centerSlug: CENTER, title: `${PREFIX} d${daysFromNow}`, daysFromNow });
      classIds.push(c!.liveClassId);
      return c!.liveClassId;
    };
    const [a, b, c, nextMonth] = [await seed(2), await seed(3), await seed(4), await seed(40)];
    const book = (liveClassId: string) => req.post("/api/reservations", { data: { liveClassId } });

    expect((await book(a)).status()).toBe(201);
    expect((await book(b)).status()).toBe(201);

    const third = await book(c);
    expect(third.status()).toBe(400);
    const body = await third.json();
    expect(body.code).toBe("PLAN_LIMIT_REACHED");
    expect(body.message).toContain("Ya usaste tus 2 clases de este mes");
    expect(body.message).toContain("Se renueva el");

    expect((await book(nextMonth)).status()).toBe(201);
  });

  test("H1: congelar y descongelar deja el historial (abre y cierra la fila)", async ({ request }) => {
    const seeded = await seedPeriodLimitedPlanForUser({
      centerSlug: CENTER,
      userEmail: EMAIL,
      planName: `${PREFIX} freeze`,
      validityPeriod: "QUARTERLY",
      maxReservations: 6,
      maxReservationsPerMonth: 2,
    });
    test.skip(!seeded, "Sin DB");
    const url = `/api/admin/user-plans/${seeded!.userPlanId}`;

    const frozen = await request.patch(url, { data: { action: "freeze", reason: "E2E viaje" } });
    expect(frozen.status(), await frozen.text()).toBe(200);
    expect(await getUserPlanFreezes(seeded!.userPlanId)).toEqual([
      { frozenAt: expect.any(Date), unfrozenAt: null },
    ]);

    const unfrozen = await request.patch(url, { data: { action: "unfreeze" } });
    expect(unfrozen.status(), await unfrozen.text()).toBe(200);
    const rows = await getUserPlanFreezes(seeded!.userPlanId);
    expect(rows).toHaveLength(1);
    expect(rows![0].unfrozenAt).toBeInstanceOf(Date);
  });
});

test.describe("Tienda — switch Mensual/Trimestral y modalidad", () => {
  const monthly = `${PREFIX} Tienda Mensual`;
  const quarterly = `${PREFIX} Tienda Trimestral`;
  const single = `${PREFIX} Tienda Suelta`;
  let quarterlyId: string | null = null;

  test.beforeAll(async () => {
    await createStorePlan({ centerSlug: CENTER, name: monthly, validityPeriod: "MONTHLY", maxReservations: 8 });
    quarterlyId = await createStorePlan({
      centerSlug: CENTER,
      name: quarterly,
      validityPeriod: "QUARTERLY",
      maxReservations: 24,
    });
    await createStorePlan({ centerSlug: CENTER, name: single, validityPeriod: "MONTHLY", maxReservations: 1 });
  });

  test.afterAll(async () => {
    await setCenterLiveModalityLabel(CENTER, "LIVE");
    await cleanupPlans(`${PREFIX} Tienda`);
  });

  test("E3: el switch cambia las tarjetas y 'Sin compromiso' queda siempre visible", async ({ page }) => {
    test.skip(!quarterlyId, "Sin DB");
    await page.goto("/panel/tienda");
    const switchGroup = page.getByRole("group", { name: "Duración del plan" });
    await expect(switchGroup).toBeVisible({ timeout: 15000 });

    await expect(page.getByRole("heading", { name: monthly })).toBeVisible();
    await expect(page.getByRole("heading", { name: quarterly })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Sin compromiso" })).toBeVisible();
    await expect(page.getByRole("heading", { name: single })).toBeVisible();

    await switchGroup.getByRole("button", { name: "Trimestral" }).click();
    await expect(page.getByRole("heading", { name: quarterly })).toBeVisible();
    await expect(page.getByRole("heading", { name: monthly })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: single })).toBeVisible();
    await expect(page.getByText("Vigencia 3 meses").first()).toBeVisible();
  });

  test("E4: el admin elige 'Presencial' y la tienda lo muestra", async ({ page }) => {
    await page.goto("/panel/configuracion");
    await page.getByLabel("Modalidad de tus clases con profe").selectOption("PRESENTIAL");
    await page.getByRole("button", { name: "Guardar configuración" }).click();
    await expect(page.getByRole("button", { name: "Guardar configuración" })).toBeEnabled({ timeout: 15000 });

    await page.goto("/panel/tienda");
    await expect(page.getByText("Presencial", { exact: true }).first()).toBeVisible({ timeout: 15000 });
  });

  test("E5: el formulario guarda 'Máx por mes' y permite borrarlo", async ({ page }) => {
    test.skip(!quarterlyId, "Sin DB");
    await page.goto(`/panel/planes/${quarterlyId}/editar`);
    await page.getByLabel("Máx por mes").fill("8");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page).toHaveURL(/\/panel\/planes$/, { timeout: 15000 });
    expect(await getPlanMaxPerMonth(quarterlyId!)).toBe(8);

    await page.goto(`/panel/planes/${quarterlyId}/editar`);
    await page.getByLabel("Máx por mes").fill("");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page).toHaveURL(/\/panel\/planes$/, { timeout: 15000 });
    expect(await getPlanMaxPerMonth(quarterlyId!)).toBeNull();
  });
});
