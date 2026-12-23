import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/adapters/db/prisma", () => ({
  prisma: {
    centerMercadoPagoConfig: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
}));
vi.mock("./security-alerts", () => ({ sendSecurityAlert: vi.fn() }));

import { prisma } from "@/lib/adapters/db/prisma";
import { sendSecurityAlert } from "./security-alerts";
import { refreshExpiringMpTokens } from "./mp-token-refresh";

const DAY = 86_400_000;
const now = new Date("2026-11-03T12:00:00Z");
const findFirst = vi.mocked(prisma.centerMercadoPagoConfig.findFirst);
const update = vi.mocked(prisma.centerMercadoPagoConfig.update);

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.MP_APP_ID = "app";
  process.env.MP_CLIENT_SECRET = "secret";
});

describe("refreshExpiringMpTokens", () => {
  it("solo busca tokens del centro del deployment que vencen dentro de 30 días", async () => {
    findFirst.mockResolvedValue(null);
    mockFetch(200, {});

    expect(await refreshExpiringMpTokens(now, "c1")).toEqual({ refreshed: 0, failed: 0 });

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          centerId: "c1",
          refreshToken: { not: null },
          OR: [{ tokenExpiresAt: null }, { tokenExpiresAt: { lte: new Date(now.getTime() + 30 * DAY) } }],
        },
      })
    );
  });

  it("renueva y guarda el token nuevo con su vencimiento", async () => {
    findFirst.mockResolvedValue({ centerId: "c1", refreshToken: "old-rt" } as never);
    const fetchMock = mockFetch(200, { access_token: "new-at", refresh_token: "new-rt", expires_in: 180 * 86_400 });

    const result = await refreshExpiringMpTokens(now, "c1");

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      grant_type: "refresh_token",
      refresh_token: "old-rt",
    });
    expect(update).toHaveBeenCalledWith({
      where: { centerId: "c1" },
      data: { accessToken: "new-at", refreshToken: "new-rt", tokenExpiresAt: new Date(now.getTime() + 180 * DAY) },
    });
    expect(result).toEqual({ refreshed: 1, failed: 0 });
    expect(sendSecurityAlert).not.toHaveBeenCalled();
  });

  it("si MP rechaza, no toca la base y manda alerta", async () => {
    findFirst.mockResolvedValue({ centerId: "c1", refreshToken: "old-rt" } as never);
    mockFetch(400, { message: "invalid_grant" });

    const result = await refreshExpiringMpTokens(now, "c1");

    expect(update).not.toHaveBeenCalled();
    expect(sendSecurityAlert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "mp_token_refresh_failed", metadata: expect.objectContaining({ centerId: "c1", status: 400 }) })
    );
    expect(result).toEqual({ refreshed: 0, failed: 1 });
  });

  it("si fetch revienta, alerta y no toca la base", async () => {
    findFirst.mockResolvedValue({ centerId: "c1", refreshToken: "rt1" } as never);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("ECONNRESET")));

    const result = await refreshExpiringMpTokens(now, "c1");

    expect(sendSecurityAlert).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ centerId: "c1", message: "ECONNRESET" }) })
    );
    expect(update).not.toHaveBeenCalled();
    expect(result).toEqual({ refreshed: 0, failed: 1 });
  });

  it("sin expires_in guarda vencimiento null (no Invalid Date)", async () => {
    findFirst.mockResolvedValue({ centerId: "c1", refreshToken: "rt" } as never);
    mockFetch(200, { access_token: "at", refresh_token: "rt2" });

    await refreshExpiringMpTokens(now, "c1");

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ tokenExpiresAt: null }) })
    );
  });

  it("sin credenciales de la app no llama a MP ni alerta por centro", async () => {
    delete process.env.MP_APP_ID;
    findFirst.mockResolvedValue({ centerId: "c1", refreshToken: "rt" } as never);
    const fetchMock = mockFetch(200, {});

    await refreshExpiringMpTokens(now, "c1");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendSecurityAlert).toHaveBeenCalledTimes(1);
  });
});
