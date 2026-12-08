/** Edge helpers used by the custom Worker entry (src/worker.ts). Pure functions: unit-tested. */

declare const __BUILD_ID__: string | undefined;
/** Unique per build, so cached HTML from a previous deploy never points at asset hashes that no longer exist. */
export const BUILD_ID: string = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";
/** Paths whose SSR HTML is cached at the edge for 5 minutes (they only change when reviews are moderated). */
export const EDGE_CACHED = new Set(["/", "/reviews"]);
export const edgeCacheKey = (origin: string, path: string): Request => new Request(`${origin}${path}?__build=${BUILD_ID}`);
/** Drop cached review-bearing pages in this colo after moderation, so changes appear immediately where the admin is. */
export async function purgeEdgeCache(origin: string): Promise<void> {
  const cache = (globalThis as unknown as { caches?: { default: Cache } }).caches?.default;
  if (!cache) return;
  await Promise.all([...EDGE_CACHED].map((p) => cache.delete(edgeCacheKey(origin, p))));
}

export const CSP_HASH_PLACEHOLDER = "__CSP_SCRIPT_HASHES__";

/** If the host is `www.<apex>`, return a 301 to the apex preserving path + query. */
export function wwwRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  if (!url.hostname.startsWith("www.")) return null;
  url.hostname = url.hostname.slice(4);
  url.protocol = "https:";
  url.port = "";
  return new Response(null, { status: 301, headers: { Location: url.toString(), "Cache-Control": "public, max-age=86400" } });
}

export function buildCsp(scriptHashes: string[], opts: { https: boolean }): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'wasm-unsafe-eval' lets Pagefind's WebAssembly search run; it does not allow eval() of JS strings.
    "script-src": ["'self'", "'wasm-unsafe-eval'", ...scriptHashes.map((h) => `'${h}'`), "https://challenges.cloudflare.com", "https://static.cloudflareinsights.com"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "https://i.ytimg.com"],
    "font-src": ["'self'"],
    "connect-src": ["'self'", "https://cloudflareinsights.com", "https://challenges.cloudflare.com"],
    "frame-src": ["https://challenges.cloudflare.com", "https://www.youtube-nocookie.com"],
    "media-src": ["'self'"],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (opts.https) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export interface HeaderOptions {
  scriptHashes: string[];
  noindex: boolean;
  https: boolean;
}

/** Return a copy of the response with security headers applied. */
export function withSecurityHeaders(response: Response, opts: HeaderOptions): Response {
  // Redirects/opaque responses may have immutable headers; always clone.
  const res = new Response(response.body, response);
  const h = res.headers;
  const type = h.get("content-type") ?? "";
  if (type.includes("text/html")) {
    h.set("Content-Security-Policy", buildCsp(opts.scriptHashes, { https: opts.https }));
  }
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("X-Frame-Options", "DENY");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set(
    "Permissions-Policy",
    "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), interest-cohort=()",
  );
  if (opts.noindex) h.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

/** Long-lived caching for fingerprinted build assets. */
export function applyAssetCaching(pathname: string, res: Response): void {
  if (pathname.startsWith("/_astro/") || pathname.startsWith("/fonts/")) {
    res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
}
