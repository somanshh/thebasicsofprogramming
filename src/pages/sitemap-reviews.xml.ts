import type { APIRoute } from "astro";
import { countApprovedReviews, getDb } from "~/lib/db";
import { showReviews } from "~/lib/stats";
export const prerender = false;

/** Lists /reviews only while it is indexable (≥ REVIEWS_THRESHOLD approved). Never lists a noindex page (§0d.11). */
export const GET: APIRoute = async ({ locals, site, url }) => {
  const env = locals.runtime.env;
  const origin = site?.origin ?? url.origin;
  let listed = false;
  try {
    listed = showReviews(await countApprovedReviews(getDb(env.DB)));
  } catch {
    listed = false;
  }
  const entry = listed ? `<url><loc>${origin}/reviews</loc></url>` : "";
  const body = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entry}</urlset>`;
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
};
