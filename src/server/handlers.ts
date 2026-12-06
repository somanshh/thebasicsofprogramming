/**
 * Framework-agnostic request handlers. Astro routes in src/pages/api/* delegate here,
 * which keeps them testable inside the Workers runtime against a real D1.
 */
import { apiError, clientIp, json, readBody, sameOrigin } from "~/lib/http";
import { contactSchema, fieldErrors, loginSchema, mentorshipRequestSchema, testimonialSchema } from "~/lib/validation";
import { verifyTurnstile } from "~/lib/turnstile";
import { sendEmail } from "~/lib/email";
import {
  contactAdminAlert, contactAutoReply, mentorshipAdminAlert, mentorshipAutoReply, reviewAdminAlert,
} from "~/lib/email-templates";
import { countApprovedReviews, eq, getDb, schema } from "~/lib/db";
import { getService, formatInr, slidingMinimum, TIERS } from "~/config/services";
import { REVIEWS_THRESHOLD } from "~/config/site";
import { constantTimeEqual } from "~/lib/crypto";
import { clearSessionCookie, createSessionToken, sessionCookie } from "~/lib/session";

export interface Ctx { waitUntil(p: Promise<unknown>): void }
type E = Env & { EMAIL_MODE?: string; SITE_URL?: string; CONTACT_EMAIL?: string };

const siteUrl = (env: E) => env.SITE_URL ?? "https://thebasicsofprogramming.com";

async function guard(request: Request, env: E, token: string | undefined): Promise<Response | null> {
  const t = await verifyTurnstile(token, env.TURNSTILE_SECRET_KEY, clientIp(request));
  if (!t.success) return apiError(403, "turnstile_failed", "Verification failed. Please refresh the page and try again.");
  return null;
}

export async function handleContact(request: Request, env: E, ctx: Ctx): Promise<Response> {
  const body = await readBody(request);
  if (!body) return apiError(400, "bad_request", "Send the form as JSON.");
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) return apiError(400, "validation_error", "Please fix the highlighted fields.", fieldErrors(parsed.error));
  const blocked = await guard(request, env, parsed.data.turnstileToken);
  if (blocked) return blocked;
  const { name, email, subject, message } = parsed.data;
  const db = getDb(env.DB);
  const [row] = await db.insert(schema.contactMessages).values({ name, email, subject, message }).returning({ id: schema.contactMessages.id });
  const id = row!.id;
  const admin = contactAdminAlert({ id, name, email, subject, message }, siteUrl(env));
  const reply = contactAutoReply(name, siteUrl(env));
  ctx.waitUntil(Promise.all([
    sendEmail(env, { to: env.FORWARD_TO_EMAIL, ...admin, replyTo: email, tags: ["contact-admin"] }),
    sendEmail(env, { to: email, ...reply, tags: ["contact-autoreply"] }),
  ]));
  return json({ ok: true }, 201);
}

export async function handleMentorshipRequest(request: Request, env: E, ctx: Ctx): Promise<Response> {
  const body = await readBody(request);
  if (!body) return apiError(400, "bad_request", "Send the form as JSON.");
  const parsed = mentorshipRequestSchema.safeParse(body);
  if (!parsed.success) return apiError(400, "validation_error", "Please fix the highlighted fields.", fieldErrors(parsed.error));
  const d = parsed.data;
  const service = getService(d.service)!;
  let amountLabel = "Quote";
  let tierLabel = "Quote";
  if (service.bookable && service.priceInr !== null) {
    tierLabel = TIERS.find((t) => t.value === d.tier)!.label;
    if (d.tier === "standard") amountLabel = formatInr(service.priceInr);
    else if (d.tier === "free_seat") amountLabel = "₹0 (free seat requested)";
    else {
      const min = slidingMinimum(service.priceInr);
      if ((d.amount ?? 0) < min) {
        return apiError(400, "validation_error", "Please fix the highlighted fields.", { amount: `The minimum is ${formatInr(min)} (20% of ${formatInr(service.priceInr)})` });
      }
      if ((d.amount ?? 0) > service.priceInr) {
        return apiError(400, "validation_error", "Please fix the highlighted fields.", { amount: `That's more than the standard price (${formatInr(service.priceInr)})` });
      }
      amountLabel = formatInr(d.amount!);
    }
  }
  const blocked = await guard(request, env, d.turnstileToken);
  if (blocked) return blocked;

  const subject = service.slug === "workshop" ? "Workshop inquiry" : `Mentorship request: ${service.title}`;
  const lines = [
    `Service: ${service.title}`,
    `Pricing: ${tierLabel} · ${amountLabel}`,
    `Country: ${d.country}`,
    `Timezone: ${d.timezone}`,
    `Preferred times: ${d.preferredSlots}`,
    `Goal: ${d.goal}`,
    ...(d.tier === "free_seat" && d.freeSeatReason && service.bookable ? [`Free-seat reason: ${d.freeSeatReason}`] : []),
  ];
  const db = getDb(env.DB);
  const [row] = await db.insert(schema.contactMessages).values({ name: d.name, email: d.email, subject, message: lines.join("\n") }).returning({ id: schema.contactMessages.id });
  const alert = mentorshipAdminAlert({
    id: row!.id, serviceTitle: service.title, tierLabel, amountLabel, name: d.name, email: d.email, country: d.country,
    timezone: d.timezone, preferredSlots: d.preferredSlots, goal: d.goal,
    freeSeatReason: d.tier === "free_seat" ? d.freeSeatReason : undefined,
  }, siteUrl(env));
  const reply = mentorshipAutoReply({ name: d.name, serviceTitle: service.title, tierLabel, amountLabel }, siteUrl(env));
  ctx.waitUntil(Promise.all([
    sendEmail(env, { to: env.FORWARD_TO_EMAIL, ...alert, replyTo: d.email, tags: ["mentorship-admin"] }),
    sendEmail(env, { to: d.email, ...reply, tags: ["mentorship-autoreply"] }),
  ]));
  return json({ ok: true }, 201);
}

export async function handleTestimonial(request: Request, env: E, ctx: Ctx): Promise<Response> {
  const body = await readBody(request);
  if (!body) return apiError(400, "bad_request", "Send the form as JSON.");
  const parsed = testimonialSchema.safeParse(body);
  if (!parsed.success) return apiError(400, "validation_error", "Please fix the highlighted fields.", fieldErrors(parsed.error));
  const blocked = await guard(request, env, parsed.data.turnstileToken);
  if (blocked) return blocked;
  const d = parsed.data;
  const topics = d.topics.map((t) => (t === "Other" && d.otherTopic ? d.otherTopic : t));
  const db = getDb(env.DB);
  const [row] = await db.insert(schema.testimonials).values({
    fullName: d.fullName, displayPref: d.displayPref, email: d.email, collegeOrCompany: d.collegeOrCompany,
    courseAndYear: d.courseAndYear ?? null, taughtFrom: d.taughtFrom, taughtTo: d.ongoing ? null : (d.taughtTo ?? null),
    topics: JSON.stringify(topics), format: d.format, rating: d.rating, story: d.story,
    linkedinUrl: d.linkedinUrl ?? null, consentPublic: 1, status: "pending",
  }).returning({ id: schema.testimonials.id });
  const alert = reviewAdminAlert({ id: row!.id, fullName: d.fullName, collegeOrCompany: d.collegeOrCompany, rating: d.rating, story: d.story, topics }, siteUrl(env));
  ctx.waitUntil(sendEmail(env, { to: env.FORWARD_TO_EMAIL, ...alert, tags: ["review-admin"] }));
  return json({ ok: true }, 201);
}

export async function handleStats(env: E): Promise<Response> {
  const n = await countApprovedReviews(getDb(env.DB));
  return json({ approvedReviews: n, threshold: REVIEWS_THRESHOLD }, 200, {
    "cache-control": "public, max-age=60, s-maxage=300",
  });
}

export async function handleAdminLogin(request: Request, env: E): Promise<Response> {
  if (!sameOrigin(request)) return apiError(403, "bad_origin", "Cross-origin request refused.");
  const body = await readBody(request);
  if (!body) return apiError(400, "bad_request", "Send the form as JSON.");
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return apiError(400, "validation_error", "Please fix the highlighted fields.", fieldErrors(parsed.error));
  const blocked = await guard(request, env, parsed.data.turnstileToken);
  if (blocked) return blocked;
  const ok = await constantTimeEqual(parsed.data.password, env.ADMIN_PASSWORD ?? "");
  if (!ok || !env.ADMIN_PASSWORD) return apiError(401, "invalid_credentials", "That password isn't right.");
  const token = await createSessionToken(env.SESSION_SECRET);
  const secure = new URL(request.url).protocol === "https:";
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(token, secure) });
}

export function handleAdminLogout(request: Request): Response {
  const secure = new URL(request.url).protocol === "https:";
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie(secure) });
}

const MODERATION = ["approve", "hide", "feature", "unfeature", "pending"] as const;
export type ModerationAction = (typeof MODERATION)[number];

export async function handleModeration(env: E, idRaw: string | undefined, action: string | undefined): Promise<Response> {
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) return apiError(400, "bad_id", "Invalid review id.");
  if (!MODERATION.includes(action as ModerationAction)) return apiError(404, "unknown_action", "Unknown action.");
  const db = getDb(env.DB);
  const t = schema.testimonials;
  const now = new Date().toISOString();
  const patch =
    action === "approve" ? { status: "approved" as const, approvedAt: now }
    : action === "hide" ? { status: "hidden" as const, featured: 0 }
    : action === "pending" ? { status: "pending" as const, featured: 0 }
    : action === "feature" ? { featured: 1 }
    : { featured: 0 };
  const res = await db.update(t).set(patch).where(eq(t.id, id)).returning({ id: t.id, status: t.status, featured: t.featured });
  if (!res.length) return apiError(404, "not_found", "Review not found.");
  return json({ ok: true, review: res[0] });
}

export async function handleMarkReplied(env: E, idRaw: string | undefined, replied = true): Promise<Response> {
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) return apiError(400, "bad_id", "Invalid message id.");
  const db = getDb(env.DB);
  const m = schema.contactMessages;
  const res = await db.update(m).set({ status: replied ? "replied" : "new" }).where(eq(m.id, id)).returning({ id: m.id });
  if (!res.length) return apiError(404, "not_found", "Message not found.");
  return json({ ok: true });
}
