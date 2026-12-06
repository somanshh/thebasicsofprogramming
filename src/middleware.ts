import { defineMiddleware } from "astro:middleware";
import { adminGuard } from "~/lib/admin-guard";

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();
  const env = context.locals.runtime?.env;
  const result = await adminGuard(context.request, env?.SESSION_SECRET ?? "");
  if (result.kind === "response") return result.response;
  if (result.kind === "authed") context.locals.isAdmin = true;
  const res = await next();
  const p = context.url.pathname;
  if (p.startsWith("/admin") || p.startsWith("/api/")) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (p.startsWith("/admin")) res.headers.set("Cache-Control", "no-store");
  }
  return res;
});
