import type { SSRManifest } from "astro";
import { App } from "astro/app";
import { handle } from "@astrojs/cloudflare/handler";
import { EDGE_CACHED, applyAssetCaching, edgeCacheKey, wwwRedirect, withSecurityHeaders } from "./lib/edge";

// Replaced after build by scripts/postbuild.mjs with the sha256 hashes of every inline <script>.
const RAW_HASHES = "__CSP_SCRIPT_HASHES__";
const SCRIPT_HASHES: string[] = RAW_HASHES.startsWith("[") ? (JSON.parse(RAW_HASHES) as string[]) : [];


export function createExports(manifest: SSRManifest) {
  const app = new App(manifest);
  return {
    default: {
      async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
        const redirect = wwwRedirect(request);
        if (redirect) return redirect;

        const url = new URL(request.url);
        const cacheable = request.method === "GET" && EDGE_CACHED.has(url.pathname) && !request.headers.has("cookie");
        const cache = (globalThis as unknown as { caches: { default: Cache } }).caches?.default;
        if (cacheable && cache) {
          const hit = await cache.match(edgeCacheKey(url.origin, url.pathname));
          if (hit) return hit;
        }

        let res = await handle(manifest, app, request as never, env as never, ctx as never);
        res = withSecurityHeaders(res, {
          scriptHashes: getHashes(),
          noindex: env.TBOP_ENV !== "production",
          https: url.protocol === "https:",
        });
        applyAssetCaching(url.pathname, res);
        if (cacheable && cache && res.status === 200) {
          res.headers.set("Cache-Control", "public, max-age=0, s-maxage=300");
          ctx.waitUntil(cache.put(edgeCacheKey(url.origin, url.pathname), res.clone()));
        }
        return res;
      },
    },
  };
}

function getHashes(): string[] {
  return SCRIPT_HASHES;
}
