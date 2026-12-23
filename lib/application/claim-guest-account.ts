/**
 * Caso de uso: reclamar una cuenta guest tras la compra.
 *
 * El comprador llega a la confirmación con un `claimToken` (en la URL, también
 * enviado por correo). Setea una contraseña → el usuario passwordless pasa a ser
 * una cuenta normal con email verificado, y puede iniciar sesión.
 *
 * Sólo aplica a usuarios passwordless sin email verificado; si ya tiene
 * contraseña o está verificado, debe iniciar sesión / recuperar contraseña.
 *
 * El token vence 72 h después de emitido (`claimTokenIssuedAt`). Vencido, la cuenta se
 * recupera con "¿Olvidaste tu contraseña?" (reset-password también sirve a
 * usuarios passwordless y verifica el email).
 */
export const CLAIM_TOKEN_TTL_MS = 72 * 60 * 60 * 1000;

/** Sin fecha de emisión (tokens anteriores a la columna) cuenta como vencido. */
export function isClaimTokenExpired(issuedAt: Date | null, now: Date = new Date()): boolean {
  return !issuedAt || now.getTime() - issuedAt.getTime() > CLAIM_TOKEN_TTL_MS;
}

export interface ClaimGuestAccountDeps {
  findTicketByClaimToken: (
    token: string
  ) => Promise<{ id: string; userId: string; claimTokenIssuedAt: Date | null } | null>;
  findUserAuthById: (userId: string) => Promise<{ hasPassword: boolean; emailVerified: boolean } | null>;
  setPasswordAndVerify: (userId: string, passwordHash: string) => Promise<void>;
  hashPassword: (password: string) => Promise<string>;
}

export type ClaimGuestAccountResult =
  | { success: true }
  | { success: false; code: "INVALID_TOKEN" | "TOKEN_EXPIRED" | "ALREADY_REGISTERED" | "WEAK_PASSWORD" };

export async function claimGuestAccount(
  input: { ticketId: string; token: string; password: string },
  deps: ClaimGuestAccountDeps
): Promise<ClaimGuestAccountResult> {
  if (input.password.length < 8) {
    return { success: false, code: "WEAK_PASSWORD" };
  }

  const ticket = await deps.findTicketByClaimToken(input.token);
  if (!ticket || ticket.id !== input.ticketId) {
    return { success: false, code: "INVALID_TOKEN" };
  }
  if (isClaimTokenExpired(ticket.claimTokenIssuedAt)) {
    return { success: false, code: "TOKEN_EXPIRED" };
  }

  const auth = await deps.findUserAuthById(ticket.userId);
  if (!auth) {
    return { success: false, code: "INVALID_TOKEN" };
  }
  if (auth.hasPassword || auth.emailVerified) {
    return { success: false, code: "ALREADY_REGISTERED" };
  }

  const hash = await deps.hashPassword(input.password);
  await deps.setPasswordAndVerify(ticket.userId, hash);
  return { success: true };
}
