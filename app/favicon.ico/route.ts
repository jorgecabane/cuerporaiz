import { getSiteContext } from "@/lib/seo/metadata";
import { withSanityImageParams } from "@/lib/sanity/image";

/** Clientes que piden /favicon.ico directo (lectores RSS, bots): redirige al favicon del centro. */
export async function GET(request: Request) {
  const favicon = (await getSiteContext())?.siteConfig?.faviconUrl;
  if (!favicon) return new Response(null, { status: 404 });
  const target = new URL(withSanityImageParams(favicon, { w: 32, h: 32, fit: "crop" }), request.url);
  return Response.redirect(target, 302);
}
