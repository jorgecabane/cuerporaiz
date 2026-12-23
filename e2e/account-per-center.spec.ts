import { test, expect, type APIRequestContext } from "@playwright/test";
import { ensureE2EUser, getE2EPrisma, hashE2EPassword } from "./helpers/cleanup";

/**
 * Una cuenta por centro: el mismo email en dos centros son dos cuentas
 * independientes. El deployment E2E sirve el centro `e2e-test`
 * (NEXT_PUBLIC_DEFAULT_CENTER_SLUG); la otra cuenta vive en `e2e-acct-other`.
 */
const EMAIL = "same-email-two-centers@e2e.test";
const OTHER_SLUG = "e2e-acct-other";
const OTHER_PASSWORD = "OtherCenter1234";
const OWN_PASSWORD = "OwnCenter1234";

async function cleanup() {
  const prisma = await getE2EPrisma();
  await prisma.loginAttempt.deleteMany({ where: { email: EMAIL } });
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await prisma.center.deleteMany({ where: { slug: OTHER_SLUG } });
}

async function login(req: APIRequestContext, password: string, extra: Record<string, string> = {}) {
  const { csrfToken } = await (await req.get("/api/auth/csrf")).json();
  await req.post("/api/auth/callback/credentials", {
    form: { csrfToken, email: EMAIL, password, json: "true", ...extra },
    maxRedirects: 0,
  });
  return (await req.get("/api/auth/session")).json();
}

test.describe("Cuenta por centro — mismo email en dos centros", () => {
  test.describe.configure({ mode: "serial" });

  let otherCenterId: string;
  let otherUserId: string;
  let otherHash: string;
  let deployCenterId: string;

  test.beforeAll(async () => {
    await cleanup();
    const prisma = await getE2EPrisma();
    deployCenterId = (await prisma.center.findUniqueOrThrow({ where: { slug: "e2e-test" } })).id;
    otherCenterId = (await prisma.center.create({ data: { name: "Otro centro E2E", slug: OTHER_SLUG } })).id;
    otherHash = await hashE2EPassword(OTHER_PASSWORD);
    const other = await ensureE2EUser({
      centerId: otherCenterId,
      email: EMAIL,
      passwordHash: otherHash,
      role: "STUDENT",
    });
    otherUserId = other!.id;
  });

  test.afterAll(cleanup);

  test("signup con un email que existe en otro centro crea una cuenta nueva en este centro", async ({ request }) => {
    const res = await request.post("/api/auth/signup", {
      data: { email: EMAIL, password: OWN_PASSWORD, name: "Cuenta propia", centerId: OTHER_SLUG },
    });
    expect(res.status()).toBe(201);

    const prisma = await getE2EPrisma();
    const users = await prisma.user.findMany({ where: { email: EMAIL }, orderBy: { createdAt: "asc" } });
    expect(users).toHaveLength(2);
    const [other, own] = users;
    expect(other.id).toBe(otherUserId);
    expect(other.centerId).toBe(otherCenterId);
    expect(other.passwordHash).toBe(otherHash); // la cuenta del otro centro no se tocó
    expect(own.centerId).toBe(deployCenterId); // el centerId del body se ignora
    const roles = await prisma.userCenterRole.findMany({ where: { userId: own.id } });
    expect(roles.map((r) => r.centerId)).toEqual([deployCenterId]);

    // Signup repetido en este centro sí choca.
    const again = await request.post("/api/auth/signup", {
      data: { email: EMAIL, password: OWN_PASSWORD },
    });
    expect(again.status()).toBe(409);
  });

  test("login usa la cuenta del centro del deployment, no la del otro centro", async ({ playwright, baseURL }) => {
    const prisma = await getE2EPrisma();
    await prisma.user.updateMany({
      where: { email: EMAIL, centerId: deployCenterId },
      data: { emailVerifiedAt: new Date() },
    });
    const own = await prisma.user.findFirstOrThrow({ where: { email: EMAIL, centerId: deployCenterId } });

    const fresh = () =>
      playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });

    // Contraseña de la cuenta del otro centro, aunque el cliente mande ese centro → no entra.
    const otherReq = await fresh();
    const rejected = await login(otherReq, OTHER_PASSWORD, { centerId: OTHER_SLUG });
    expect(rejected?.user).toBeUndefined();
    await otherReq.dispose();

    const ownReq = await fresh();
    const session = await login(ownReq, OWN_PASSWORD, { centerId: OTHER_SLUG });
    expect(session?.user?.id).toBe(own.id);
    expect(session?.user?.centerId).toBe(deployCenterId);
    await ownReq.dispose();
  });

  test("forgot-password sólo genera token para la cuenta de este centro", async ({ request }) => {
    const res = await request.post("/api/auth/forgot-password", {
      data: { email: EMAIL, centerId: OTHER_SLUG },
    });
    expect(res.status()).toBe(200);

    const prisma = await getE2EPrisma();
    const tokens = await prisma.passwordResetToken.findMany({
      where: { user: { email: EMAIL } },
      select: { user: { select: { centerId: true } } },
    });
    expect(tokens.map((t) => t.user.centerId)).toEqual([deployCenterId]);
  });
});
