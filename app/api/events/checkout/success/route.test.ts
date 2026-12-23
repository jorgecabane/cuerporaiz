import { describe, it, expect, vi } from "vitest";

const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  })
);
vi.mock("next/navigation", () => ({ redirect }));

import { GET } from "./route";

async function target(query: string): Promise<string> {
  try {
    await GET(new Request(`https://example.com/api/events/checkout/success?${query}`));
  } catch (err) {
    return (err as Error).message.replace("REDIRECT:", "");
  }
  throw new Error("expected redirect");
}

describe("GET /api/events/checkout/success", () => {
  it("guest con token en la back_url → confirmación pública con ese token", async () => {
    expect(await target("ticketId=t1&token=abc")).toBe("/eventos/confirmacion/t1?token=abc");
  });

  it("guest sin token (email ya tenía usuario) → confirmación sin token", async () => {
    expect(await target("ticketId=t1&guest=1")).toBe("/eventos/confirmacion/t1");
  });

  it("sólo ticketId (sin token) → nunca expone la confirmación por token", async () => {
    const url = await target("ticketId=t1&payment_id=9");
    expect(url).toMatch(/^\/checkout-evento\/gracias\?/);
    expect(url).not.toContain("token");
  });
});
