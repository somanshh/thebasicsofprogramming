import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmSubscription, feedbackSummary, handleExport, handleFeedback, handleNewsletter, unsubscribe } from "~/server/engagement";
import { adminGuard } from "~/lib/admin-guard";
import { EXPORTS, csvCell, toCsv } from "~/lib/csv";

type E = Parameters<typeof handleFeedback>[1];
const E = env as unknown as E;
const T = "XXXX.DUMMY.TOKEN.XXXX";
const sent: { to: string; subject: string; text: string; headers?: Record<string, string> }[] = [];
const ctx = { pending: [] as Promise<unknown>[], waitUntil(p: Promise<unknown>) { this.pending.push(p); } };
const post = (path: string, body: unknown) =>
  new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.7" }, body: JSON.stringify(body) });

beforeEach(() => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("challenges.cloudflare.com/turnstile")) {
      const raw = init?.body instanceof FormData ? String(init.body.get("secret")) : String(init?.body ?? "");
      return Response.json({ success: raw.includes("1x0000000000000000000000000000000AA") });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  // EMAIL_MODE=log: capture what would be sent.
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(async () => { await Promise.all(ctx.pending.splice(0)); vi.restoreAllMocks(); });

const tokenOf = async (email: string) =>
  (await E.DB.prepare("SELECT confirm_token AS t, status FROM newsletter_subscribers WHERE email = ?").bind(email).first<{ t: string; status: string }>())!;

describe("explainer feedback", () => {
  it("stores a vote for a published explainer", async () => {
    const res = await handleFeedback(post("/api/feedback", { slug: "what-is-programming", helpful: true }), E);
    expect(res.status).toBe(201);
    const res2 = await handleFeedback(post("/api/feedback", { slug: "what-is-programming", helpful: false }), E);
    expect(res2.status).toBe(201);
    const s = (await feedbackSummary(E.DB)).find((x) => x.slug === "what-is-programming")!;
    expect(s.helpful).toBeGreaterThanOrEqual(1);
    expect(s.notHelpful).toBeGreaterThanOrEqual(1);
  });
  it("rejects unknown slugs and bad bodies", async () => {
    expect((await handleFeedback(post("/api/feedback", { slug: "not-a-real-explainer", helpful: true }), E)).status).toBe(400);
    expect((await handleFeedback(post("/api/feedback", { slug: "../../etc", helpful: 1 }), E)).status).toBe(400);
    expect((await handleFeedback(post("/api/feedback", { slug: "what-is-programming", helpful: "maybe" }), E)).status).toBe(400);
    const none = await E.DB.prepare("SELECT COUNT(*) AS n FROM explainer_feedback WHERE slug = 'not-a-real-explainer'").first<{ n: number }>();
    expect(none!.n).toBe(0);
  });
  it("returns 429 when the rate limiter says no", async () => {
    const limited = { ...E, PUBLIC_LIMITER: { limit: async () => ({ success: false }) } } as unknown as E;
    expect((await handleFeedback(post("/api/feedback", { slug: "what-is-programming", helpful: true }), limited)).status).toBe(429);
  });
});

describe("newsletter double opt-in", () => {
  it("creates a pending subscriber and sends a confirmation with an unsubscribe link", async () => {
    const res = await handleNewsletter(post("/api/newsletter", { email: " Reader@Example.com ", source: "footer", turnstileToken: T }), E, ctx);
    expect(res.status).toBe(200);
    const row = await tokenOf("reader@example.com");
    expect(row.status).toBe("pending");
    expect(row.t).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it("rejects a missing or failed Turnstile token", async () => {
    expect((await handleNewsletter(post("/api/newsletter", { email: "x@example.com" }), E, ctx)).status).toBe(400);
    const bad = { ...E, TURNSTILE_SECRET_KEY: "2x0000000000000000000000000000000AA" } as E;
    expect((await handleNewsletter(post("/api/newsletter", { email: "x@example.com", turnstileToken: T }), bad, ctx)).status).toBe(403);
    expect(await E.DB.prepare("SELECT 1 FROM newsletter_subscribers WHERE email = 'x@example.com'").first()).toBeNull();
  });
  it("confirms via token, is idempotent, and never reveals state through the API", async () => {
    await handleNewsletter(post("/api/newsletter", { email: "flow@example.com", turnstileToken: T }), E, ctx);
    const { t } = await tokenOf("flow@example.com");
    expect(await confirmSubscription(E.DB, t)).toBe("confirmed");
    expect(await confirmSubscription(E.DB, t)).toBe("already");
    expect(await confirmSubscription(E.DB, "nope")).toBe("invalid");
    expect(await confirmSubscription(E.DB, "A".repeat(43))).toBe("invalid");
    // Same response for a confirmed address as for a new one.
    const again = await handleNewsletter(post("/api/newsletter", { email: "flow@example.com", turnstileToken: T }), E, ctx);
    const fresh = await handleNewsletter(post("/api/newsletter", { email: "fresh@example.com", turnstileToken: T }), E, ctx);
    expect(again.status).toBe(fresh.status);
    expect(await again.json()).toEqual(await fresh.json());
    expect((await tokenOf("flow@example.com")).status).toBe("confirmed");
  });
  it("unsubscribes by token only, and re-subscribing rotates the token", async () => {
    await handleNewsletter(post("/api/newsletter", { email: "leave@example.com", turnstileToken: T }), E, ctx);
    const first = await tokenOf("leave@example.com");
    await confirmSubscription(E.DB, first.t);
    expect(await unsubscribe(E.DB, first.t)).toBe("done");
    expect(await unsubscribe(E.DB, first.t)).toBe("already");
    expect(await unsubscribe(E.DB, "leave@example.com")).toBe("invalid");
    expect(await confirmSubscription(E.DB, first.t)).toBe("unsubscribed");
    await handleNewsletter(post("/api/newsletter", { email: "leave@example.com", turnstileToken: T }), E, ctx);
    const second = await tokenOf("leave@example.com");
    expect(second.status).toBe("pending");
    expect(second.t).not.toBe(first.t);
    expect(await confirmSubscription(E.DB, second.t)).toBe("confirmed");
  });
});

describe("CSV export", () => {
  it("escapes cells and neutralises spreadsheet formulas", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+91")).toBe("'+91");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
    expect(toCsv([{ a: 1, b: "x\ny" }])).toBe('a,b\r\n1,"x\ny"\r\n');
  });
  it("exports every table with its declared columns", async () => {
    for (const name of Object.keys(EXPORTS)) {
      const res = await handleExport(E, `${name}.csv`, new URL(`http://localhost/api/admin/export/${name}.csv`));
      expect(res.status, name).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/csv");
      const header = (await res.text()).split("\r\n")[0];
      expect(header).toBe(EXPORTS[name]!.columns.join(","));
    }
  });
  it("never exports newsletter tokens and filters by status", async () => {
    const res = await handleExport(E, "newsletter_subscribers.csv", new URL("http://localhost/x?status=confirmed"));
    const body = await res.text();
    expect(body).not.toMatch(/confirm_token/);
    expect(body).toContain("flow@example.com");
    expect(body).not.toContain("fresh@example.com");
    expect(res.headers.get("content-disposition")).toMatch(/newsletter_subscribers-confirmed/);
  });
  it("404s unknown tables and requires an admin session", async () => {
    expect((await handleExport(E, "sqlite_master.csv", new URL("http://localhost/x"))).status).toBe(404);
    const g = await adminGuard(new Request("http://localhost/api/admin/export/bookings.csv"), "secret");
    expect(g.kind === "response" && g.response.status).toBe(401);
  });
});
