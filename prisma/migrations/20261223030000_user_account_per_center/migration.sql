-- Una cuenta por centro: cada User pertenece a exactamente un Center.
-- El email (y googleId) pasan a ser únicos por centro en vez de globales.
--
-- Precondición: cada User tiene exactamente UNA fila en UserCenterRole (es la
-- que define su centro). Si no se cumple, la migración aborta ANTES de tocar
-- datos para no asignar centros a ciegas.

-- 1. Guard: abortar si algún usuario no tiene exactamente una membresía.
DO $$
DECLARE
  bad_count integer;
BEGIN
  SELECT count(*) INTO bad_count
  FROM "User" u
  WHERE (SELECT count(*) FROM "UserCenterRole" r WHERE r."userId" = u."id") <> 1;

  IF bad_count > 0 THEN
    RAISE EXCEPTION 'user_account_per_center: % usuario(s) con membresías != 1. Resolver a mano antes de migrar (ver PR "cuenta por centro").', bad_count;
  END IF;
END $$;

-- 2. Columna nullable + backfill desde la única membresía.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "centerId" TEXT;

UPDATE "User" u
SET "centerId" = r."centerId"
FROM "UserCenterRole" r
WHERE r."userId" = u."id"
  AND u."centerId" IS NULL;

-- 3. Obligatoria + FK (Restrict: borrar un centro con usuarios falla en vez de borrarlos).
ALTER TABLE "User" ALTER COLUMN "centerId" SET NOT NULL;

ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_centerId_fkey";
ALTER TABLE "User" ADD CONSTRAINT "User_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "Center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 4. Únicos globales → únicos por centro.
DROP INDEX IF EXISTS "User_email_key";
DROP INDEX IF EXISTS "User_googleId_key";
CREATE UNIQUE INDEX IF NOT EXISTS "User_centerId_email_key" ON "User"("centerId", "email");
CREATE UNIQUE INDEX IF NOT EXISTS "User_centerId_googleId_key" ON "User"("centerId", "googleId");
