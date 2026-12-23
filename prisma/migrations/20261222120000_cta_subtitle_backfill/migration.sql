-- El subtítulo por defecto del CTA pasó a ser neutro; Cuerpo Raíz conserva el suyo en datos.
UPDATE "CenterSiteSection" s
SET "subtitle" = 'El camino empieza aquí'
FROM "Center" c
WHERE c."id" = s."centerId"
  AND c."slug" = 'cuerporaiz'
  AND s."sectionKey" = 'cta'
  AND s."subtitle" IS NULL;
