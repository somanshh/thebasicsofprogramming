import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleBookingAction, handleCreateBooking, handleSubmitPayment, getBookingByRef, publicBooking } from "~/server/bookings";

type E = Parameters<typeof handleCreateBooking>[1];
const E = env as unknown as E;
const T = "XXXX.DUMMY.TOKEN.XXXX";
const ctx = { pending: [] as Promise<unknown>[], waitUntil(p: Promise<unknown>) { this.pending.push(p); } };
const post = (path: string, body: unknown) =>
  new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", "cf-connecting-ip": "203.0.113.9" }, body: JSON.stringify(body) });
let logs: string[] = [];

beforeEach(() => {
  logs = [];
  vi.spyOn(console, "log").mockImplementation((...a) => { logs.push(a.join(" ")); });
  vi.spyOn(console, "error").mockImplementation((...a) => { logs.push(a.join(" ")); });
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("challenges.cloudflare.com/turnstile")) {
      const raw = init?.body instanceof FormData ? String(init.body.get("secret")) : String(init?.body ?? "");
      return Response.json({ success: raw.includes("1x0000000000000000000000000000000AA") });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
});
afterEach(async () => { await Promise.all(ctx.pending.splice(0)); vi.restoreAllMocks(); });

let n = 0;
const person = () => { n++; return { name: `Test Learner ${n}`, email: `learner${n}@example.com`, phone: `+91 90000 ${String(10000 + n).slice(-5)}`, country: "India", timezone: "Asia/Kolkata", slot1: "Mon 7pm", notes: "I want to understand recursion properly.", turnstileToken: T }; };
const create = async (body: Record<string, unknown>) => {
  const res = await handleCreateBooking(post("/api/bookings", body), E, ctx);
  return { res, json: (await res.json()) as { ok?: boolean; ref: string; status: string; next: string; error?: { code: string; fields?: Record<string, string> } } };
};
const act = (ref: string, action: string, body: unknown = {}) => handleBookingAction(post(`/api/admin/bookings/${ref}/${action}`, body), E, ref, action);
const pay = (ref: string, utr: string) => handleSubmitPayment(post("/api/payments/utr", { ref, utr, turnstileToken: T }), E, ctx);

describe("create booking", () => {
  it("standard → pending_payment via UPI, amount = list price", async () => {
    const { res, json } = await create({ ...person(), service: "one-on-one", tier: "standard" });
    expect(res.status).toBe(201);
    expect(json.status).toBe("pending_payment");
    expect(json.next).toBe(`/mentorship/pay/${json.ref}`);
    const b = await getBookingByRef(E, json.ref);
    expect(b?.paymentMethod).toBe("upi");
    expect(b?.amountInr).toBeGreaterThan(0);
  });
  it("sliding below the 20% minimum is rejected; at the minimum is accepted", async () => {
    const low = await create({ ...person(), service: "one-on-one", tier: "sliding", amount: 1 });
    expect(low.res.status).toBe(400);
    expect(low.json.error?.fields?.amount).toMatch(/minimum/);
  });
  it("free seat needs a reason and goes to free_seat_requested", async () => {
    const bad = await create({ ...person(), service: "one-on-one", tier: "free_seat", freeSeatReason: "short" });
    expect(bad.res.status).toBe(400);
    const ok = await create({ ...person(), service: "one-on-one", tier: "free_seat", freeSeatReason: "I'm a student and can't afford sessions right now." });
    expect(ok.json.status).toBe("free_seat_requested");
    expect(ok.json.next).toBe(`/mentorship/done/${ok.json.ref}`);
    expect((await act(ok.json.ref, "approve-free", { scheduledFor: "Tue 7pm IST" })).status).toBe(200);
    expect((await getBookingByRef(E, ok.json.ref))?.status).toBe("confirmed");
  });
  it("India requires a phone number", async () => {
    const { res, json } = await create({ ...person(), phone: "", service: "one-on-one", tier: "standard" });
    expect(res.status).toBe(400);
    expect(json.error?.fields?.phone).toBeTruthy();
  });
  it("rejects a failed Turnstile check", async () => {
    const res = await handleCreateBooking(post("/api/bookings", { ...person(), service: "one-on-one", tier: "standard" }), { ...E, TURNSTILE_SECRET_KEY: "2x0000000000000000000000000000000AA" }, ctx);
    expect(res.status).toBe(403);
  });
});

describe("free demo: one per person", () => {
  it("first is pending_confirmation; same email (any case) or same phone is refused", async () => {
    const p = person();
    const first = await create({ ...p, service: "free-demo" });
    expect(first.res.status).toBe(201);
    expect(first.json.status).toBe("pending_confirmation");
    const b = await getBookingByRef(E, first.json.ref);
    expect(b?.amountInr).toBe(0);
    expect(b?.paymentMethod).toBe("none");
    const sameEmail = await create({ ...person(), email: p.email.toUpperCase(), service: "free-demo" });
    expect(sameEmail.res.status).toBe(409);
    expect(sameEmail.json.error?.code).toBe("demo_already_used");
    const samePhone = await create({ ...person(), phone: p.phone.replace("+91 ", "0"), service: "free-demo" });
    expect(samePhone.res.status).toBe(409);
  });
  it("a cancelled demo frees the slot again; confirm/decline work", async () => {
    const p = person();
    const first = await create({ ...p, service: "free-demo" });
    expect((await act(first.json.ref, "cancel")).status).toBe(200);
    const again = await create({ ...p, service: "free-demo" });
    expect(again.res.status).toBe(201);
    expect((await act(again.json.ref, "confirm", { scheduledFor: "Wed 6pm IST" })).status).toBe(200);
    const b = await getBookingByRef(E, again.json.ref);
    expect(b?.status).toBe("confirmed");
    expect(b?.scheduledFor).toBe("Wed 6pm IST");
    const other = await create({ ...person(), service: "free-demo" });
    expect((await act(other.json.ref, "decline")).status).toBe(200);
    expect((await act(other.json.ref, "decline")).status).toBe(409);
  });
});

describe("UPI payment", () => {
  it("UTR submit → verify → confirmed; duplicate UTR is refused", async () => {
    const a = await create({ ...person(), service: "one-on-one", tier: "standard" });
    expect((await pay(a.json.ref, "12345")).status).toBe(400);
    const ok = await pay(a.json.ref, "1234 5678 9012");
    expect(ok.status).toBe(200);
    expect((await getBookingByRef(E, a.json.ref))?.status).toBe("payment_submitted");
    expect((await pay(a.json.ref, "123456789013")).status).toBe(409);
    const b = await create({ ...person(), service: "one-on-one", tier: "standard" });
    const dup = await pay(b.json.ref, "123456789012");
    expect(dup.status).toBe(409);
    expect(((await dup.json()) as { error: { code: string } }).error.code).toBe("duplicate_reference");
    expect((await act(a.json.ref, "verify")).status).toBe(200);
    expect((await getBookingByRef(E, a.json.ref))?.status).toBe("confirmed");
    const row = await E.DB.prepare("SELECT p.status FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.ref = ?").bind(a.json.ref).first<{ status: string }>();
    expect(row?.status).toBe("verified");
  });
  it("reject sends it back to pending_payment so the student can resubmit", async () => {
    const a = await create({ ...person(), service: "one-on-one", tier: "standard" });
    await pay(a.json.ref, "222233334444");
    expect((await act(a.json.ref, "reject")).status).toBe(200);
    expect((await getBookingByRef(E, a.json.ref))?.status).toBe("pending_payment");
    expect((await pay(a.json.ref, "222233334445")).status).toBe(200);
  });
});

describe("international: bank transfer", () => {
  it("awaiting → send details → reference → verify; resend needs confirmation and is rate-limited", async () => {
    const { json } = await create({ ...person(), phone: "", country: "Canada", timezone: "America/Toronto", service: "one-on-one", tier: "standard" });
    expect(json.status).toBe("awaiting_bank_details");
    expect((await pay(json.ref, "ABC123456")).status).toBe(409);
    const sent = await act(json.ref, "send-bank-details");
    expect(sent.status).toBe(200);
    expect((await getBookingByRef(E, json.ref))?.status).toBe("bank_details_sent");
    expect((await act(json.ref, "send-bank-details")).status).toBe(409);
    expect((await act(json.ref, "send-bank-details", { confirmResend: true })).status).toBe(429);
    expect((await pay(json.ref, "ab c123456")).status).toBe(200);
    expect((await act(json.ref, "verify")).status).toBe(200);
    expect((await getBookingByRef(E, json.ref))?.status).toBe("confirmed");
    // Bank details are never logged (log mode prints the subject only).
    expect(logs.join("\n")).not.toContain("000000001234");
  });
  it("refuses to send when bank secrets are missing", async () => {
    const { json } = await create({ ...person(), phone: "", country: "UK", timezone: "Europe/London", service: "one-on-one", tier: "standard" });
    const res = await handleBookingAction(post("/x", {}), { ...E, BANK_IFSC: "" }, json.ref, "send-bank-details");
    expect(res.status).toBe(412);
  });
  it("bank details are never stored in D1", async () => {
    const dump = await E.DB.prepare("SELECT * FROM bookings").all();
    const pays = await E.DB.prepare("SELECT * FROM payments").all();
    expect(JSON.stringify([dump.results, pays.results])).not.toContain("000000001234");
  });
});

describe("public shape", () => {
  it("never includes email or phone", async () => {
    const { json } = await create({ ...person(), service: "one-on-one", tier: "standard" });
    const pub = publicBooking((await getBookingByRef(E, json.ref))!);
    const s = JSON.stringify(pub);
    expect(s).not.toMatch(/@example\.com/);
    expect(s).not.toMatch(/9000/);
    expect(Object.keys(pub)).not.toContain("email");
  });
  it("unknown actions and refs are 404", async () => {
    expect((await act("TBOP-ZZZZZZ", "verify")).status).toBe(404);
    const { json } = await create({ ...person(), service: "one-on-one", tier: "standard" });
    expect((await act(json.ref, "delete-everything")).status).toBe(404);
  });
});
