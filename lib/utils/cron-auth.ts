/**
 * Vercel Cron manda `Authorization: Bearer <CRON_SECRET>`.
 * Sin CRON_SECRET configurado se rechaza todo: si no, "Bearer undefined" pasaría
 * (p. ej. en un deploy de otro centro que comparte la DB y no debe correr crons).
 */
export function isCronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}
