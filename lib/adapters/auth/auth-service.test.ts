import { describe, expect, it, vi, beforeEach } from "vitest";
import bcrypt from "bcryptjs";

const mocks = vi.hoisted(() => ({
  findByEmail: vi.fn(),
  findMembership: vi.fn(),
  findUser: vi.fn(),
}));

vi.mock("@/lib/adapters/db", () => ({ userRepository: { findByEmail: mocks.findByEmail } }));
vi.mock("@/lib/adapters/db/prisma", () => ({
  prisma: {
    userCenterRole: { findFirst: mocks.findMembership },
    user: { findUnique: mocks.findUser },
  },
}));

import { authService } from "./auth-service";

describe("authService.authenticateWithCredentials — una cuenta por centro", () => {
  beforeEach(() => vi.clearAllMocks());

  it("busca la cuenta por (centro, email) y devuelve ese centro", async () => {
    const hash = await bcrypt.hash("secret123", 4);
    mocks.findByEmail.mockResolvedValue({ id: "u1", email: "a@b.cl" });
    mocks.findMembership.mockResolvedValue({ role: "STUDENT", centerId: "c1" });
    mocks.findUser.mockResolvedValue({ id: "u1", passwordHash: hash });

    const result = await authService.authenticateWithCredentials("a@b.cl", "secret123", "c1");

    expect(mocks.findByEmail).toHaveBeenCalledWith("c1", "a@b.cl");
    expect(result.centerId).toBe("c1");
  });

  it("sin cuenta en ese centro → credenciales inválidas (aunque exista en otro)", async () => {
    mocks.findByEmail.mockResolvedValue(null);
    await expect(authService.authenticateWithCredentials("a@b.cl", "x", "c1")).rejects.toThrow(
      "INVALID_CREDENTIALS"
    );
  });
});
