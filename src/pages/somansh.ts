import type { APIRoute } from "astro";
import { SITE } from "~/config/site";
export const prerender = false;
// Release 1: temporary (302) to the founder card. Release 2 switches this to a 301 to the portfolio (PORTFOLIO_URL).
export const GET: APIRoute = ({ locals, url }) => {
  const portfolio = locals.runtime.env.PORTFOLIO_URL;
  if (portfolio) return Response.redirect(portfolio, 301);
  return new Response(null, { status: 302, headers: { Location: new URL(SITE.founderFallback, url).toString(), "Cache-Control": "no-store" } });
};
