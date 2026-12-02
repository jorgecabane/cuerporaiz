import { describe, it, expect } from "vitest";
import { upsertSiteConfigSchema, updateSiteSectionSchema, createSiteSectionItemSchema, reorderSchema } from "./site-config-dto";

describe("upsertSiteConfigSchema", () => {
  it("accepts valid config with hex colors", () => {
    const result = upsertSiteConfigSchema.safeParse({
      heroTitle: "Bienvenidos",
      colorPrimary: "#2D3B2A",
      colorSecondary: "#B85C38",
    });
    expect(result.success).toBe(true);
  });

  it("accepts 3-digit hex", () => {
    const result = upsertSiteConfigSchema.safeParse({ colorPrimary: "#FFF" });
    expect(result.success).toBe(true);
  });

  it("rejects invalid hex color", () => {
    const result = upsertSiteConfigSchema.safeParse({ colorPrimary: "not-a-color" });
    expect(result.success).toBe(false);
  });

  it("rejects CSS injection in color", () => {
    const result = upsertSiteConfigSchema.safeParse({ colorPrimary: "#000; } body { display: none" });
    expect(result.success).toBe(false);
  });

  it("rejects non-https image URL", () => {
    const result = upsertSiteConfigSchema.safeParse({ heroImageUrl: "http://example.com/img.jpg" });
    expect(result.success).toBe(false);
  });

  it("accepts https image URL", () => {
    const result = upsertSiteConfigSchema.safeParse({ heroImageUrl: "https://example.com/img.jpg" });
    expect(result.success).toBe(true);
  });

  it("accepts https faviconUrl", () => {
    const result = upsertSiteConfigSchema.safeParse({ faviconUrl: "https://cdn.sanity.io/images/p/d/abc.png" });
    expect(result.success).toBe(true);
  });

  it("accepts null faviconUrl", () => {
    const result = upsertSiteConfigSchema.safeParse({ faviconUrl: null });
    expect(result.success).toBe(true);
  });

  it("rejects non-https faviconUrl", () => {
    const result = upsertSiteConfigSchema.safeParse({ faviconUrl: "http://example.com/favicon.png" });
    expect(result.success).toBe(false);
  });

  it("rejects javascript: URL", () => {
    const result = upsertSiteConfigSchema.safeParse({ logoUrl: "javascript:alert(1)" });
    expect(result.success).toBe(false);
  });

  describe("asset URLs admiten rutas relativas same-origin", () => {
    it.each(["logoUrl", "faviconUrl", "heroImageUrl", "libraryHeroImageUrl"])(
      "acepta ruta relativa en %s (ej. assets/uploads same-origin)",
      (field) => {
        const result = upsertSiteConfigSchema.safeParse({ [field]: "/checkout-icons/mphands.svg" });
        expect(result.success).toBe(true);
      },
    );

    it("acepta otra ruta relativa de upload", () => {
      const result = upsertSiteConfigSchema.safeParse({ logoUrl: "/uploads/logo-123.png" });
      expect(result.success).toBe(true);
    });

    it("sigue aceptando https en asset URLs", () => {
      const result = upsertSiteConfigSchema.safeParse({ logoUrl: "https://cdn.sanity.io/x.png" });
      expect(result.success).toBe(true);
    });

    it("rechaza protocol-relative //host (evita https://host externo encubierto)", () => {
      const result = upsertSiteConfigSchema.safeParse({ logoUrl: "//evil.com/x.png" });
      expect(result.success).toBe(false);
    });

    it("sigue rechazando http:// en logoUrl", () => {
      const result = upsertSiteConfigSchema.safeParse({ logoUrl: "http://example.com/x.png" });
      expect(result.success).toBe(false);
    });
  });

  it("accepts null values", () => {
    const result = upsertSiteConfigSchema.safeParse({ heroTitle: null, colorPrimary: null });
    expect(result.success).toBe(true);
  });

  it("accepts empty object", () => {
    const result = upsertSiteConfigSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  describe("blogEnabled + blogLabel", () => {
    it("accepts blogEnabled true + blogLabel", () => {
      const result = upsertSiteConfigSchema.safeParse({
        blogEnabled: true,
        blogLabel: "Diario",
      });
      expect(result.success).toBe(true);
    });

    it("accepts blogEnabled false alone", () => {
      const result = upsertSiteConfigSchema.safeParse({ blogEnabled: false });
      expect(result.success).toBe(true);
    });

    it("rejects empty blogLabel", () => {
      const result = upsertSiteConfigSchema.safeParse({ blogLabel: "" });
      expect(result.success).toBe(false);
    });

    it("rejects blogLabel longer than 40 chars", () => {
      const result = upsertSiteConfigSchema.safeParse({ blogLabel: "a".repeat(41) });
      expect(result.success).toBe(false);
    });

    it("trims whitespace from blogLabel", () => {
      const result = upsertSiteConfigSchema.safeParse({ blogLabel: "  Blog  " });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.blogLabel).toBe("Blog");
      }
    });

    it("rejects non-boolean blogEnabled", () => {
      const result = upsertSiteConfigSchema.safeParse({ blogEnabled: "yes" });
      expect(result.success).toBe(false);
    });
  });

  describe("heroOverlayEnabled", () => {
    it("accepts true", () => {
      const result = upsertSiteConfigSchema.safeParse({ heroOverlayEnabled: true });
      expect(result.success).toBe(true);
    });

    it("accepts false", () => {
      const result = upsertSiteConfigSchema.safeParse({ heroOverlayEnabled: false });
      expect(result.success).toBe(true);
    });

    it("accepts omitted (optional)", () => {
      const result = upsertSiteConfigSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("rejects non-boolean", () => {
      const result = upsertSiteConfigSchema.safeParse({ heroOverlayEnabled: "yes" });
      expect(result.success).toBe(false);
    });
  });

  describe("seoTitle + seoDescription", () => {
    it("accepts seoTitle within 120 chars", () => {
      const result = upsertSiteConfigSchema.safeParse({ seoTitle: "a".repeat(120) });
      expect(result.success).toBe(true);
    });

    it("rejects seoTitle longer than 120 chars", () => {
      const result = upsertSiteConfigSchema.safeParse({ seoTitle: "a".repeat(121) });
      expect(result.success).toBe(false);
    });

    it("accepts seoDescription within 300 chars", () => {
      const result = upsertSiteConfigSchema.safeParse({ seoDescription: "a".repeat(300) });
      expect(result.success).toBe(true);
    });

    it("rejects seoDescription longer than 300 chars", () => {
      const result = upsertSiteConfigSchema.safeParse({ seoDescription: "a".repeat(301) });
      expect(result.success).toBe(false);
    });

    it("accepts null seo fields", () => {
      const result = upsertSiteConfigSchema.safeParse({ seoTitle: null, seoDescription: null });
      expect(result.success).toBe(true);
    });

    it("trims whitespace from seoTitle", () => {
      const result = upsertSiteConfigSchema.safeParse({ seoTitle: "  Cuerpo Raíz  " });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.seoTitle).toBe("Cuerpo Raíz");
    });
  });
});

describe("updateSiteSectionSchema", () => {
  it("accepts title and visible", () => {
    const result = updateSiteSectionSchema.safeParse({ title: "Equipo", visible: true });
    expect(result.success).toBe(true);
  });

  it("accepts partial update", () => {
    const result = updateSiteSectionSchema.safeParse({ visible: false });
    expect(result.success).toBe(true);
  });
});

describe("createSiteSectionItemSchema", () => {
  it("accepts valid item", () => {
    const result = createSiteSectionItemSchema.safeParse({
      title: "Trinidad Cáceres",
      description: "Profesora de yoga",
      imageUrl: "https://example.com/trini.jpg",
    });
    expect(result.success).toBe(true);
  });

  it("accepts free text in linkUrl (labels, tags, etc.)", () => {
    const result = createSiteSectionItemSchema.safeParse({ linkUrl: "Packs online" });
    expect(result.success).toBe(true);
  });

  describe("href", () => {
    it.each([
      ["/#agenda", "internal anchor"],
      ["/planes", "internal path"],
      ["/sobre", "internal path"],
      ["https://example.com/foo", "https URL"],
      ["http://example.com", "http URL"],
      ["mailto:hola@ejemplo.cl", "mailto link"],
      ["tel:+56912345678", "tel link"],
    ])("accepts %s (%s)", (href) => {
      const result = createSiteSectionItemSchema.safeParse({ href });
      expect(result.success).toBe(true);
    });

    it.each([
      ["javascript:alert(1)"],
      ["not-a-url"],
      ["ftp://example.com"],
      ["data:text/html;base64,PHA+"],
    ])("rejects %s", (href) => {
      const result = createSiteSectionItemSchema.safeParse({ href });
      expect(result.success).toBe(false);
    });

    it("accepts null", () => {
      const result = createSiteSectionItemSchema.safeParse({ href: null });
      expect(result.success).toBe(true);
    });

    it("transforms empty string to null", () => {
      const result = createSiteSectionItemSchema.safeParse({ href: "" });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.href).toBe(null);
    });

    it("rejects strings longer than 500 chars", () => {
      const result = createSiteSectionItemSchema.safeParse({
        href: "/" + "a".repeat(501),
      });
      expect(result.success).toBe(false);
    });
  });
});

describe("reorderSchema", () => {
  it("accepts array of IDs", () => {
    const result = reorderSchema.safeParse({ orderedIds: ["id1", "id2", "id3"] });
    expect(result.success).toBe(true);
  });

  it("rejects empty IDs", () => {
    const result = reorderSchema.safeParse({ orderedIds: [""] });
    expect(result.success).toBe(false);
  });
});

describe("site theming fields", () => {
  it("accepts the optional theming fields on the site config", () => {
    const result = upsertSiteConfigSchema.safeParse({
      logoIncludesName: true,
      logoLightUrl: "https://cdn.sanity.io/images/x/y/logo.svg",
      markUrl: null,
      heroEmphasisColor: "#F0C9B6",
      footerTagline: "me siento a mirar.",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a non-hex hero emphasis color", () => {
    expect(upsertSiteConfigSchema.safeParse({ heroEmphasisColor: "red" }).success).toBe(false);
  });

  it("accepts section background/layout and null to reset to the default", () => {
    expect(updateSiteSectionSchema.safeParse({ background: "secondary" }).success).toBe(true);
    expect(updateSiteSectionSchema.safeParse({ layout: "staggered" }).success).toBe(true);
    expect(updateSiteSectionSchema.safeParse({ background: null, layout: null }).success).toBe(true);
  });

  it("rejects unknown section background/layout values", () => {
    expect(updateSiteSectionSchema.safeParse({ background: "tertiary" }).success).toBe(false);
    expect(updateSiteSectionSchema.safeParse({ layout: "masonry" }).success).toBe(false);
  });
});
