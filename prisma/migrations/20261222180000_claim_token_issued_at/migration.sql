-- Emisión del claimToken guest: el reclamo vence 72 h después de emitido.
ALTER TABLE "EventTicket" ADD COLUMN "claimTokenIssuedAt" TIMESTAMP(3);

-- Rotar los tokens de guests aún sin reclamar: pudieron filtrarse por la ruta
-- de éxito anterior (los entregaba a quien tuviera el ticketId) y ningún correo
-- los llevaba. Sin extensiones (pgcrypto no está garantizado): 64 hex vía md5;
-- el id del ticket asegura unicidad.
UPDATE "EventTicket" t
SET "claimToken" = md5(random()::text || clock_timestamp()::text || t."id")
                || md5(random()::text || clock_timestamp()::text || t."id"),
    "claimTokenIssuedAt" = now()
FROM "User" u
WHERE u."id" = t."userId"
  AND t."claimToken" IS NOT NULL
  AND u."passwordHash" = ''
  AND u."emailVerifiedAt" IS NULL;
