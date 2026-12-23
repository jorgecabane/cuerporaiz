import { redirect } from "next/navigation";

/**
 * Back URL de MercadoPago: pago aprobado de un EventTicket.
 * - Compra guest (`guest=1`): redirige a la confirmación pública. Si el guest
 *   es nuevo la back_url trae `token` (la confirmación lo valida); si el email
 *   ya tenía usuario no hay token y la página pide revisar el correo. Nunca se
 *   lee el token desde la DB por ticketId: el ticketId no es secreto.
 * - Compra autenticada: redirige a /checkout-evento/gracias.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ticketId = searchParams.get("ticketId");
  const externalReference = searchParams.get("external_reference");
  const paymentId = searchParams.get("payment_id");
  const token = searchParams.get("token");

  if (ticketId && (token || searchParams.get("guest") === "1")) {
    const path = `/eventos/confirmacion/${encodeURIComponent(ticketId)}`;
    redirect(token ? `${path}?token=${encodeURIComponent(token)}` : path);
  }

  const params = new URLSearchParams();
  if (ticketId) params.set("ticketId", ticketId);
  if (externalReference) params.set("ref", externalReference);
  if (paymentId) params.set("paymentId", paymentId);
  params.set("result", "success");

  redirect(`/checkout-evento/gracias?${params.toString()}`);
}
