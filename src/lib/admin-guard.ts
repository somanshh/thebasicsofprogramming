import { apiError, sameOrigin } from "./http";
import { readCookie, SESSION_COOKIE, verifySessionToken } from "./session";

export type GuardResult = { kind: "pass" } | { kind: "response"; response: Response } | { kind: "authed" };

const PUBLIC_ADMIN = new Set(["/admin/login", "/api/admin/login"]);

/** Decide what to do with a request under /admin or /api/admin. Pure + unit-tested. */
export async function adminGuard(request: Request, secret: string): Promise<GuardResult> {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/$/, "");
  const isApi = p.startsWith("/api/admin");
  const isPage = p === "/admin" || p.startsWith("/admin/");
  if (!isApi && !isPage) return { kind: "pass" };
  if (request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request)) {
    return { kind: "response", response: apiError(403, "bad_origin", "Cross-origin request refused.") };
  }
  if (PUBLIC_ADMIN.has(p)) return { kind: "pass" };
  const ok = await verifySessionToken(readCookie(request.headers.get("cookie"), SESSION_COOKIE), secret);
  if (ok) return { kind: "authed" };
  if (isApi) return { kind: "response", response: apiError(401, "unauthorized", "Sign in first.") };
  return { kind: "response", response: new Response(null, { status: 302, headers: { Location: "/admin/login", "Cache-Control": "no-store" } }) };
}
