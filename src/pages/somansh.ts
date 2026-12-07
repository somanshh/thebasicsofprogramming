import type { APIRoute } from "astro";
import { SITE } from "~/config/site";
export const prerender = false;
// Permanent (301) short link to the portfolio (PORTFOLIO_URL in wrangler.jsonc). Falls back to a temporary 302
// to the founder card only if the variable is ever emptied.
export const GET: APIRoute = ({ locals, url }) => {
  const portfolio = locals.runtime.env.PORTFOLIO_URL;
  if (portfolio) return Response.redirect(portfolio, 301);
  return new Response(null, { status: 302, headers: { Location: new URL(SITE.founderFallback, url).toString(), "Cache-Control": "no-store" } });
};
