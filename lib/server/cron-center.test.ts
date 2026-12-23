import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const findBySlug = vi.hoisted(() => vi.fn());
const sendSecurityAlert = vi.hoisted(() => vi.fn());
vi.mock("@/lib/adapters/db", () => ({ centerRepository: { findBySlug } }));
vi.mock("@/lib/application/security-alerts", () => ({ sendSecurityAlert }));

import { getCronCenterId } from "./cron-center";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getCronCenterId", () => {
  it("devuelve el centro del slug del deployment", async () => {
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_CENTER_SLUG", "garza");
    findBySlug.mockResolvedValue({ id: "c-garza" });
    expect(await getCronCenterId("x")).toBe("c-garza");
    expect(findBySlug).toHaveBeenCalledWith("garza");
    expect(sendSecurityAlert).not.toHaveBeenCalled();
  });

  it("sin slug no procesa ningún centro y alerta", async () => {
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_CENTER_SLUG", "");
    expect(await getCronCenterId("x")).toBeNull();
    expect(findBySlug).not.toHaveBeenCalled();
    expect(sendSecurityAlert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "cron_center_misconfigured", metadata: { cron: "x", slug: "" } })
    );
  });

  it("slug desconocido no procesa ningún centro y alerta", async () => {
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_CENTER_SLUG", "nope");
    findBySlug.mockResolvedValue(null);
    expect(await getCronCenterId("x")).toBeNull();
    expect(sendSecurityAlert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "cron_center_misconfigured", metadata: { cron: "x", slug: "nope" } })
    );
  });
});
