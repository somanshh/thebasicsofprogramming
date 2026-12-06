import type { APIRoute } from "astro";
import { BUILD_ENV } from "~/config/site";
export const prerender = true;
export const GET: APIRoute = ({ site }) => {
  const origin = site?.origin ?? "https://thebasicsofprogramming.com";
  if (BUILD_ENV !== "production") return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
  const body = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nDisallow: /share-your-story\n\nSitemap: ${origin}/sitemap-index.xml\n`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
};
