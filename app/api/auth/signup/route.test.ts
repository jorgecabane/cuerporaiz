import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  findByEmail: vi.fn(),
  create: vi.fn(async () => ({ id: "u-new", email: "a@b.cl", name: null })),
  addRole: vi.fn(async () => undefined),
}));

vi.mock("@/lib/adapters/db", () => ({
  userRepository: { findByEmail: mocks.findByEmail, create: mocks.create, addRole: mocks.addRole },
  authTokenRepository: {},
}));
vi.mock("@/lib/adapters/auth", () => ({
  authService: { hashPassword: vi.fn(async () => "hash") },
}));
vi.mock("@/lib/server/default-center", () => ({
  getDefaultCenter: vi.fn(async () => ({ id: "deploy-center", welcomeEmailCustomBody: null })),
}));
vi.mock("@/lib/application/send-email", () => ({ sendEmailSafe: vi.fn() }));
vi.mock("@/lib/application/request-email-verification", () => ({
  requestEmailVerification: vi.fn(async () => "tok"),
}));
vi.mock("@/lib/email/branding", () => ({ getEmailBranding: vi.fn(async () => ({})) }));
vi.mock("@/lib/email", () => ({ buildWelcomeStudentEmail: vi.fn(() => ({})) }));
vi.mock("@/lib/email/auth", () => ({ buildEmailVerificationEmail: vi.fn(() => ({})) }));

import { POST } from "./route";

function signup(body: Record<string, unknown>) {
  return POST(
    new Request("http://localhost/api/auth/signup", { method: "POST", body: JSON.stringify(body) })
  );
}

describe("POST /api/auth/signup — una cuenta por centro", () => {
  beforeEach(() => vi.clearAllMocks());

  it("crea la cuenta en el centro del deployment, ignorando el centerId del body", async () => {
    mocks.findByEmail.mockResolvedValue(null);
    const res = await signup({ email: "a@b.cl", password: "12345678", centerId: "otro-centro" });
    expect(res.status).toBe(201);
    expect(mocks.findByEmail).toHaveBeenCalledWith("deploy-center", "a@b.cl");
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ centerId: "deploy-center", email: "a@b.cl" })
    );
    expect(mocks.addRole).toHaveBeenCalledWith("u-new", "deploy-center", "STUDENT");
  });

  it("rechaza si el email ya tiene cuenta en este centro", async () => {
    mocks.findByEmail.mockResolvedValue({ id: "u-existing" });
    const res = await signup({ email: "a@b.cl", password: "12345678" });
    expect(res.status).toBe(409);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
