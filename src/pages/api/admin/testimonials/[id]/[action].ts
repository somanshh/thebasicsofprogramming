import type { APIRoute } from "astro";
import { handleModeration } from "~/server/handlers";
import { purgeEdgeCache } from "~/lib/edge";
export const prerender = false;
export const POST: APIRoute = async ({ params, locals, url }) => {
  const res = await handleModeration(locals.runtime.env, params.id, params.action);
  if (res.ok) locals.runtime.ctx.waitUntil(purgeEdgeCache(url.origin));
  return res;
};
