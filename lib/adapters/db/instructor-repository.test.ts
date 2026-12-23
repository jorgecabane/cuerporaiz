import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/adapters/db/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
    userCenterRole: { upsert: vi.fn(), create: vi.fn() },
  },
}));

import { prisma } from "@/lib/adapters/db/prisma";
import { instructorRepository } from "./instructor-repository";

const user = { id: "u1", centerId: "c1", name: "Ana", email: "ana@x.cl", imageUrl: null };
const membership = (role: string) => ({ id: "m1", userId: "u1", centerId: "c1", role, createdAt: new Date() });

function givenExistingUser(role: string) {
  vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...user, memberships: [membership(role)] } as never);
  vi.mocked(prisma.user.update).mockResolvedValue(user as never);
  vi.mocked(prisma.userCenterRole.upsert).mockResolvedValue(membership(role) as never);
}

describe("instructorRepository.create with an existing account in the center", () => {
  beforeEach(() => vi.clearAllMocks());

  it("upserts the membership to INSTRUCTOR instead of creating a duplicate", async () => {
    givenExistingUser("STUDENT");
    const result = await instructorRepository.create("c1", { name: "Ana", email: "ana@x.cl" });

    expect(prisma.userCenterRole.create).not.toHaveBeenCalled();
    expect(prisma.userCenterRole.upsert).toHaveBeenCalledWith({
      where: { userId_centerId: { userId: "u1", centerId: "c1" } },
      create: { userId: "u1", centerId: "c1", role: "INSTRUCTOR" },
      update: { role: "INSTRUCTOR" },
    });
    expect(result.userId).toBe("u1");
  });

  it("does not demote an administrator", async () => {
    givenExistingUser("ADMINISTRATOR");
    await instructorRepository.create("c1", { name: "Ana", email: "ana@x.cl" });

    expect(vi.mocked(prisma.userCenterRole.upsert).mock.calls[0][0].update).toEqual({});
  });
});
