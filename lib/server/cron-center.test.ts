import { describe, it, expect, vi, beforeEach } from "vitest";

const findBySlug = vi.hoisted(() => vi.fn());
vi.mock("@/lib/adapters/db", () => ({ centerRepository: { findBySlug } }));

import { getCronCenterId } from "./cron-center";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getCronCenterId", () => {
  it("devuelve el centro del slug del deployment", async () => {
    process.env.NEXT_PUBLIC_DEFAULT_CENTER_SLUG = "garza";
    findBySlug.mockResolvedValue({ id: "c-garza" });
    expect(await getCronCenterId("x")).toBe("c-garza");
    expect(findBySlug).toHaveBeenCalledWith("garza");
  });

  it("sin slug no procesa ningún centro", async () => {
    delete process.env.NEXT_PUBLIC_DEFAULT_CENTER_SLUG;
    expect(await getCronCenterId("x")).toBeNull();
    expect(findBySlug).not.toHaveBeenCalled();
  });

  it("slug desconocido no procesa ningún centro", async () => {
    process.env.NEXT_PUBLIC_DEFAULT_CENTER_SLUG = "nope";
    findBySlug.mockResolvedValue(null);
    expect(await getCronCenterId("x")).toBeNull();
  });
});
