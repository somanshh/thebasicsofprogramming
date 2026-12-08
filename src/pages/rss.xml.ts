import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { SITE } from "~/config/site";

export const prerender = true;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** RSS 2.0 feed of published explainers, newest first. Links always use the production origin. */
export const GET: APIRoute = async ({ site }) => {
  const origin = (site?.origin ?? SITE.productionUrl).replace(/\/$/, "");
  const items = (await getCollection("explainers", (e) => !e.data.draft)).sort(
    (a, b) => +b.data.publishedAt - +a.data.publishedAt || b.data.order - a.data.order,
  );
  const latest = items.reduce((m, e) => Math.max(m, +e.data.updatedAt), 0);
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>The Basics of Programming: Explainers</title>
<link>${origin}/learn</link>
<atom:link href="${origin}/rss.xml" rel="self" type="application/rss+xml" />
<description>Interactive explainers that take tech from a real-life analogy down to the 0s and 1s.</description>
<language>en</language>
<lastBuildDate>${new Date(latest || Date.now()).toUTCString()}</lastBuildDate>
${items
  .map((e) => {
    const url = `${origin}/learn/explainers/${e.data.slug}`;
    return `<item>
<title>${esc(e.data.title)}</title>
<link>${url}</link>
<guid isPermaLink="true">${url}</guid>
<description>${esc(e.data.summary)}</description>
<pubDate>${e.data.publishedAt.toUTCString()}</pubDate>
</item>`;
  })
  .join("\n")}
</channel>
</rss>
`;
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
};
