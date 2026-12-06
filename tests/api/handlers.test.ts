import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleAdminLogin, handleContact, handleMarkReplied, handleMentorshipRequest, handleModeration, handleStats, handleTestimonial,
} from "~/server/handlers";

type E = Parameters<typeof handleContact>[1];
const E = env as unknown as E & { TURNSTILE_SECRET_KEY: string };
const T = "XXXX.DUMMY.TOKEN.XXXX";
const ctx = { pending: [] as Promise<unknown>[], waitUntil(p: Promise<unknown>) { this.pending.push(p); } };
const post = (path: string, body: unknown) =>
  new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", "cf-connecting-ip": "203.0.113.9" }, body: JSON.stringify(body) });

// Turnstile siteverify is mocked: Cloudflare's documented test secrets "1x…" pass and "2x…" fail.
beforeEach(() => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("challenges.cloudflare.com/turnstile")) {
      const raw = init?.body instanceof FormData ? String(init.body.get("secret")) : String(init?.body ?? "");
      const pass = raw.includes("1x0000000000000000000000000000000AA");
      return Response.json({ success: pass, "error-codes": pass ? [] : ["invalid-input-response"] });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
});
afterEach(async () => { await Promise.all(ctx.pending.splice(0)); vi.restoreAllMocks(); });

const story = { fullName: "Asha Verma", displayPref: "first_initial", email: "asha.private@example.com", collegeOrCompany: "Example College", taughtFrom: "2024-01", taughtTo: "2024-03", topics: ["Python"], format: "one_on_one", rating: 5, story: "Recursion finally made sense after we traced it like a stack of plates together.", consent: true, turnstileToken: T };

describe("contact", () => {
  it("stores a valid message", async () => {
    const res = await handleContact(post("/api/contact", { name: "Asha", email: "a@example.com", subject: "General", message: "Do you teach on weekends?", turnstileToken: T }), E, ctx);
    expect(res.status).toBe(201);
    const row = await E.DB.prepare("SELECT subject, status FROM contact_messages ORDER BY id DESC LIMIT 1").first();
    expect(row).toEqual({ subject: "General", status: "new" });
  });
  it("returns field errors for invalid input", async () => {
    const res = await handleContact(post("/api/contact", { name: "", email: "x" }), E, ctx);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { fields: Record<string, string> } };
    expect(body.error.fields.email).toBeTruthy();
  });
  it("rejects a failed Turnstile check", async () => {
    const res = await handleContact(post("/api/contact", { name: "Asha", email: "a@example.com", subject: "General", message: "Do you teach on weekends?", turnstileToken: T }), { ...E, TURNSTILE_SECRET_KEY: "2x0000000000000000000000000000000AA" }, ctx);
    expect(res.status).toBe(403);
  });
});

describe("mentorship request", () => {
  const base = { service: "one-on-one", name: "Ravi", email: "ravi@example.com", country: "India", timezone: "Asia/Kolkata", preferredSlots: "Weekday evenings", goal: "Get comfortable with pointers in C++.", turnstileToken: T };
  it("stores the request as a contact message with the service in the subject", async () => {
    const res = await handleMentorshipRequest(post("/api/mentorship-request", { ...base, tier: "standard" }), E, ctx);
    expect(res.status).toBe(201);
    const row = await E.DB.prepare("SELECT subject FROM contact_messages ORDER BY id DESC LIMIT 1").first<{ subject: string }>();
    expect(row?.subject).toMatch(/^Mentorship request: /);
  });
  it("rejects a sliding amount below the minimum", async () => {
    const res = await handleMentorshipRequest(post("/api/mentorship-request", { ...base, tier: "sliding", amount: 10 }), E, ctx);
    expect(res.status).toBe(400);
  });
});

describe("reviews: submit → approve ×3 → public", () => {
  it("gates reviews until three are approved and never leaks emails", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await handleTestimonial(post("/api/testimonials", { ...story, email: `s${i}.private@example.com` }), E, ctx);
      expect(res.status).toBe(201);
      const row = await E.DB.prepare("SELECT id, status FROM testimonials ORDER BY id DESC LIMIT 1").first<{ id: number; status: string }>();
      expect(row?.status).toBe("pending");
      ids.push(row!.id);
    }
    const stats = async () => (await (await handleStats(E)).json()) as { approvedReviews: number };
    expect((await stats()).approvedReviews).toBe(0);
    for (const id of ids.slice(0, 2)) expect((await handleModeration(E, String(id), "approve")).status).toBe(200);
    expect((await stats()).approvedReviews).toBe(2);
    const last = await handleModeration(E, String(ids[2]), "approve");
    expect(last.status).toBe(200);
    expect(JSON.stringify(await last.clone().json())).not.toContain("@");
    const s = await handleStats(E);
    expect(((await s.json()) as { approvedReviews: number }).approvedReviews).toBe(3);
    expect((await handleModeration(E, String(ids[0]), "hide")).status).toBe(200);
    expect((await stats()).approvedReviews).toBe(2);
  });
  it("validates moderation input", async () => {
    expect((await handleModeration(E, "abc", "approve")).status).toBe(400);
    expect((await handleModeration(E, "1", "delete")).status).toBe(404);
    expect((await handleModeration(E, "99999", "approve")).status).toBe(404);
  });
});

describe("admin", () => {
  it("logs in only with the right password and sets a secure session cookie", async () => {
    const bad = await handleAdminLogin(post("/api/admin/login", { password: "wrong", turnstileToken: T }), E);
    expect(bad.status).toBe(401);
    const good = await handleAdminLogin(post("/api/admin/login", { password: "test-admin-password", turnstileToken: T }), E);
    expect(good.status).toBe(200);
    const cookie = good.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/tbop_admin=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });
  it("marks messages replied", async () => {
    const row = await E.DB.prepare("INSERT INTO contact_messages (name,email,subject,message) VALUES ('n','e@x.co','General','hello there') RETURNING id").first<{ id: number }>();
    expect((await handleMarkReplied(E, String(row!.id))).status).toBe(200);
    expect((await E.DB.prepare("SELECT status FROM contact_messages WHERE id=?").bind(row!.id).first<{ status: string }>())?.status).toBe("replied");
  });
});
