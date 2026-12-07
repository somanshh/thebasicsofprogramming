/**
 * Release 3 handlers: explainer feedback (<WasThisClear>), newsletter double opt-in, admin CSV export.
 * Framework-agnostic like ./handlers.ts, so they run under vitest-pool-workers against a real D1.
 */
import { apiError, clientIp, json, readBody } from "~/lib/http";
import { feedbackSchema, fieldErrors, newsletterSchema, tokenSchema } from "~/lib/validation";
import { verifyTurnstile } from "~/lib/turnstile";
import { sendEmail } from "~/lib/email";
import { newsletterConfirm, unsubscribeHeaders } from "~/lib/email-templates";
import { eq, getDb, schema } from "~/lib/db";
import { isExplainerSlug } from "~/lib/explainers";
import { b64url } from "~/lib/crypto";
import { EXPORTS, toCsv } from "~/lib/csv";
import type { Ctx } from "./handlers";

interface Limiter { limit(o: { key: string }): Promise<{ success: boolean }> }
type E = Env & { EMAIL_MODE?: string; SITE_URL?: string; CONTACT_EMAIL?: string; PUBLIC_LIMITER?: Limiter };

const siteUrl = (env: E) => env.SITE_URL ?? "https://thebasicsofprogramming.com";

/** Workers Rate Limiting binding (per IP + path). Absent in unit tests and local dev: always allows. */
async function allowed(request: Request, env: E): Promise<boolean> {
  if (!env.PUBLIC_LIMITER) return true;
  const key = `${clientIp(request) ?? "unknown"}:${new URL(request.url).pathname}`;
  try { return (await env.PUBLIC_LIMITER.limit({ key })).success; } catch { return true; }
}

export function newToken(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

// ── Explainer feedback ───────────────────────────────────────────────────────

export async function handleFeedback(request: Request, env: E): Promise<Response> {
  const body = await readBody(request);
  if (!body) return apiError(400, "bad_request", "Send the vote as JSON.");
  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) return apiError(400, "validation_error", "Invalid vote.", fieldErrors(parsed.error));
  if (!isExplainerSlug(parsed.data.slug)) return apiError(400, "unknown_explainer", "Unknown explainer.", { slug: "Unknown explainer" });
  if (!(await allowed(request, env))) return apiError(429, "rate_limited", "Too many votes. Try again in a minute.");
  const db = getDb(env.DB);
  await db.insert(schema.explainerFeedback).values({ slug: parsed.data.slug, helpful: parsed.data.helpful });
  return json({ ok: true }, 201);
}

export interface FeedbackSummary { slug: string; helpful: number; notHelpful: number; total: number; last: string | null }

export async function feedbackSummary(d1: D1Database): Promise<FeedbackSummary[]> {
  const { results } = await d1
    .prepare("SELECT slug, SUM(helpful) AS helpful, SUM(1 - helpful) AS notHelpful, COUNT(*) AS total, MAX(created_at) AS last FROM explainer_feedback GROUP BY slug ORDER BY total DESC")
    .all<FeedbackSummary>();
  return results;
}

// ── Newsletter (double opt-in) ──────────────────────────────────────────────

/**
 * Always answers the same way, whatever the address's current state, so the endpoint can't be used
 * to discover who is subscribed. Only pending/new/unsubscribed addresses get a confirmation email.
 */
export async function handleNewsletter(request: Request, env: E, ctx: Ctx): Promise<Response> {
  const body = await readBody(request);
  if (!body) return apiError(400, "bad_request", "Send the form as JSON.");
  const parsed = newsletterSchema.safeParse(body);
  if (!parsed.success) return apiError(400, "validation_error", "Please fix the highlighted fields.", fieldErrors(parsed.error));
  const t = await verifyTurnstile(parsed.data.turnstileToken, env.TURNSTILE_SECRET_KEY, clientIp(request));
  if (!t.success) return apiError(403, "turnstile_failed", "Verification failed. Please refresh the page and try again.");
  if (!(await allowed(request, env))) return apiError(429, "rate_limited", "Too many attempts. Try again in a minute.");

  const { email, source } = parsed.data;
  const db = getDb(env.DB);
  const n = schema.newsletterSubscribers;
  const [existing] = await db.select().from(n).where(eq(n.email, email)).limit(1);
  let token: string | null = null;
  if (!existing) {
    token = newToken();
    await db.insert(n).values({ email, status: "pending", confirmToken: token, source });
  } else if (existing.status === "pending") {
    token = existing.confirmToken; // resend the same link; older emails keep working
  } else if (existing.status === "unsubscribed") {
    token = newToken();
    await db.update(n).set({ status: "pending", confirmToken: token, confirmedAt: null, source }).where(eq(n.id, existing.id));
  }
  if (token) {
    const msg = newsletterConfirm(token, siteUrl(env));
    ctx.waitUntil(sendEmail(env, { to: email, ...msg, tags: ["newsletter-confirm"], headers: unsubscribeHeaders(token, siteUrl(env)) }));
  }
  return json({ ok: true, message: "Check your inbox for a confirmation link." }, 200);
}

export type ConfirmResult = "confirmed" | "already" | "unsubscribed" | "invalid";

export async function confirmSubscription(d1: D1Database, raw: string | null): Promise<ConfirmResult> {
  const tok = tokenSchema.safeParse(raw ?? "");
  if (!tok.success) return "invalid";
  const db = getDb(d1);
  const n = schema.newsletterSubscribers;
  const [row] = await db.select().from(n).where(eq(n.confirmToken, tok.data)).limit(1);
  if (!row) return "invalid";
  if (row.status === "confirmed") return "already";
  if (row.status === "unsubscribed") return "unsubscribed";
  await db.update(n).set({ status: "confirmed", confirmedAt: new Date().toISOString() }).where(eq(n.id, row.id));
  return "confirmed";
}

export type UnsubscribeResult = "done" | "already" | "invalid";

/** Token lookup only (never by email), so nobody can unsubscribe someone else. */
export async function findSubscriberByToken(d1: D1Database, raw: string | null) {
  const tok = tokenSchema.safeParse(raw ?? "");
  if (!tok.success) return null;
  const n = schema.newsletterSubscribers;
  const [row] = await getDb(d1).select({ id: n.id, status: n.status }).from(n).where(eq(n.confirmToken, tok.data)).limit(1);
  return row ?? null;
}

export async function unsubscribe(d1: D1Database, raw: string | null): Promise<UnsubscribeResult> {
  const row = await findSubscriberByToken(d1, raw);
  if (!row) return "invalid";
  if (row.status === "unsubscribed") return "already";
  const n = schema.newsletterSubscribers;
  await getDb(d1).update(n).set({ status: "unsubscribed" }).where(eq(n.id, row.id));
  return "done";
}

// ── Admin CSV export ─────────────────────────────────────────────────────────

const SUB_STATUSES = new Set(["pending", "confirmed", "unsubscribed"]);

export async function handleExport(env: E, tableRaw: string | undefined, url: URL): Promise<Response> {
  const name = (tableRaw ?? "").replace(/\.csv$/, "");
  const spec = EXPORTS[name];
  if (!spec) return apiError(404, "unknown_table", "No such table.");
  let sql = `SELECT ${spec.columns.map((c) => `"${c}"`).join(", ")} FROM "${spec.table}"`;
  const binds: string[] = [];
  const status = url.searchParams.get("status");
  if (name === "newsletter_subscribers" && status && SUB_STATUSES.has(status)) {
    sql += " WHERE status = ?";
    binds.push(status);
  }
  sql += " ORDER BY id";
  const { results } = await env.DB.prepare(sql).bind(...binds).all<Record<string, unknown>>();
  const day = new Date().toISOString().slice(0, 10);
  const suffix = binds.length ? `-${binds[0]}` : "";
  return new Response(toCsv(results, spec.columns), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="tbop-${name}${suffix}-${day}.csv"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
