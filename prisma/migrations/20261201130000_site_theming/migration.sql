-- Tema del sitio configurable por centro (multi-tenant). Todo es opcional:
-- con valores nulos/default cada componente mantiene su look actual.
ALTER TABLE "CenterSiteConfig"
  ADD COLUMN "logoIncludesName" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "logoLightUrl" TEXT,
  ADD COLUMN "markUrl" TEXT,
  ADD COLUMN "heroEmphasisColor" TEXT,
  ADD COLUMN "footerTagline" TEXT;

ALTER TABLE "CenterSiteSection"
  ADD COLUMN "background" TEXT,
  ADD COLUMN "layout" TEXT;

-- El lema del footer estaba hardcodeado con el de Cuerpo Raíz: se mueve a su config.
UPDATE "CenterSiteConfig"
SET "footerTagline" = E'cuerpo, respiración y placer.\nel camino de regreso a ti.'
WHERE "centerId" IN (SELECT id FROM "Center" WHERE slug = 'cuerporaiz');

-- Los textos por defecto de los componentes eran la copy de Cuerpo Raíz (multi-tenant: ahora son
-- neutros). Para que Cuerpo Raíz se vea igual, se copian a su config donde no tenía valor propio.
UPDATE "CenterSiteConfig"
SET
  "heroTitle"        = COALESCE("heroTitle", E'cuerpo,\n*respiración*\ny placer.'),
  "heroSubtitle"     = COALESCE("heroSubtitle", 'el camino de regreso a ti.'),
  "heroEyebrow"      = COALESCE("heroEyebrow", 'yoga con identidad'),
  "seoTitle"         = COALESCE("seoTitle", 'Cuerpo Raíz — yoga con identidad para volver a tu cuerpo'),
  "seoDescription"   = COALESCE("seoDescription", 'Yoga con identidad en Vitacura. Clases presenciales y online, membresía, retiros y biblioteca on demand — el camino de regreso a tu cuerpo.'),
  "blogHeroTitle"    = COALESCE("blogHeroTitle", 'Ideas sobre cuerpo, respiración y el camino de regreso a ti.'),
  "blogHeroSubtitle" = COALESCE("blogHeroSubtitle", 'Ensayos, prácticas guiadas y crónicas desde la sala de Vitacura y los retiros.'),
  "contactEmail"     = COALESCE("contactEmail", 'cuerporaiztrinidad@gmail.com')
WHERE "centerId" IN (SELECT id FROM "Center" WHERE slug = 'cuerporaiz');
