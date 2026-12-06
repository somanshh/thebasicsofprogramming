import { describe, expect, it } from "vitest";
import { constantTimeEqual } from "~/lib/crypto";
import { createSessionToken, readCookie, SESSION_TTL_SECONDS, verifySessionToken } from "~/lib/session";
import { adminGuard } from "~/lib/admin-guard";
import { buildCsp, withSecurityHeaders, wwwRedirect } from "~/lib/edge";
import { showReviews } from "~/lib/stats";

const SECRET = "unit-secret";

describe("crypto + session", () => {
  it("compares in constant time correctly", async () => {
    expect(await constantTimeEqual("abc", "abc")).toBe(true);
    expect(await constantTimeEqual("abc", "abd")).toBe(false);
    expect(await constantTimeEqual("abc", "abcd")).toBe(false);
  });
  it("issues and verifies tokens, rejecting tampering, wrong secrets and expiry", async () => {
    const now = Date.now();
    const t = await createSessionToken(SECRET, now);
    expect(await verifySessionToken(t, SECRET, now)).toBe(true);
    expect(await verifySessionToken(t, "other", now)).toBe(false);
    expect(await verifySessionToken(t.slice(0, -2) + "xx", SECRET, now)).toBe(false);
    expect(await verifySessionToken(t, SECRET, now + (SESSION_TTL_SECONDS + 1) * 1000)).toBe(false);
    expect(await verifySessionToken(undefined, SECRET)).toBe(false);
  });
  it("reads cookies", () => expect(readCookie("a=1; tbop_admin=xyz; b=2", "tbop_admin")).toBe("xyz"));
});

describe("adminGuard", () => {
  it("passes public pages and the login endpoints", async () => {
    expect((await adminGuard(new Request("https://x.test/learn"), SECRET)).kind).toBe("pass");
    expect((await adminGuard(new Request("https://x.test/admin/login"), SECRET)).kind).toBe("pass");
  });
  it("returns 401 for admin APIs and redirects admin pages without a session", async () => {
    const api = await adminGuard(new Request("https://x.test/api/admin/testimonials/1/approve", { method: "POST", headers: { origin: "https://x.test" } }), SECRET);
    expect(api.kind === "response" && api.response.status).toBe(401);
    const page = await adminGuard(new Request("https://x.test/admin"), SECRET);
    expect(page.kind === "response" && page.response.headers.get("location")).toBe("/admin/login");
  });
  it("refuses cross-origin mutations", async () => {
    const r = await adminGuard(new Request("https://x.test/api/admin/logout", { method: "POST", headers: { origin: "https://evil.test" } }), SECRET);
    expect(r.kind === "response" && r.response.status).toBe(403);
  });
  it("accepts a valid session cookie", async () => {
    const t = await createSessionToken(SECRET);
    const r = await adminGuard(new Request("https://x.test/admin", { headers: { cookie: `tbop_admin=${t}` } }), SECRET);
    expect(r.kind).toBe("authed");
  });
});

describe("edge", () => {
  it("redirects www to apex keeping path and query", () => {
    const r = wwwRedirect(new Request("https://www.thebasicsofprogramming.com/learn?a=1"));
    expect(r?.status).toBe(301);
    expect(r?.headers.get("location")).toBe("https://thebasicsofprogramming.com/learn?a=1");
    expect(wwwRedirect(new Request("https://thebasicsofprogramming.com/"))).toBeNull();
  });
  it("builds a strict CSP with script hashes", () => {
    const csp = buildCsp(["sha256-abc"], { https: true });
    expect(csp).toContain("'sha256-abc'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("'unsafe-inline' 'unsafe-eval'");
  });
  it("adds security headers to HTML", () => {
    const res = withSecurityHeaders(new Response("<p>", { headers: { "content-type": "text/html" } }), { scriptHashes: [], noindex: true, https: true });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBeTruthy();
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });
});

describe("review gating", () => {
  it("shows reviews only at 3 or more", () => {
    expect(showReviews(0)).toBe(false);
    expect(showReviews(2)).toBe(false);
    expect(showReviews(3)).toBe(true);
  });
});
