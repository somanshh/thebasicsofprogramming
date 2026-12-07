/**
 * Booking + payment handlers (SPEC §6.5, §0d.5, §0d.10). Framework-agnostic so they run in Vitest against D1.
 * Public responses never include the booker's email or phone.
 */
import { z } from "zod";
import { apiError, clientIp, json, readBody } from "~/lib/http";
import { bookingSchema, fieldErrors, paymentSchema } from "~/lib/validation";
import { verifyTurnstile } from "~/lib/turnstile";
import { sendEmail } from "~/lib/email";
import {
  bankDetailsEmail, bookingAdminAlert, bookingCancelled, bookingConfirmed, bookingDeclined, bookingReceived, paymentRejected,
  type BookingEmailData,
} from "~/lib/email-templates";
import { and, desc, eq, getDb, schema } from "~/lib/db";
import { inArray, ne, or } from "drizzle-orm";
import { formatInr, getService, slidingMinimum, TIERS, type BookingTier } from "~/config/services";
import {
  ADMIN_ACTIONS, BANK_REF_PATTERN, bankSendAllowed, bankStatus, canSubmitPayment, generateRef, initialState, nextStatus,
  normaliseBankRef, normaliseEmail, normalisePhone, UTR_PATTERN, type AdminAction, type BankEnv,
} from "~/lib/booking";
import type { Ctx } from "./handlers";

type E = Env & BankEnv & { EMAIL_MODE?: string; SITE_URL?: string; CONTACT_EMAIL?: string };
type Booking = typeof schema.bookings.$inferSelect;
const siteUrl = (env: E) => env.SITE_URL ?? "https://thebasicsofprogramming.com";

export const DEMO_ALREADY_USED = "Looks like you've already had your free demo. Here are the regular options.";

export function tierLabel(tier: BookingTier): string {
  return tier === "free_demo" ? "Free demo" : TIERS.find((t) => t.value === tier)?.label ?? tier;
}

export function emailData(b: Booking): BookingEmailData {
  const service = getService(b.serviceSlug);
  return {
    ref: b.ref, serviceTitle: service?.title ?? b.serviceSlug, tier: b.tier, tierLabel: tierLabel(b.tier), amountInr: b.amountInr,
    name: b.name, email: b.email, phone: b.phone, country: b.country, timezone: b.timezone, preferredSlots: b.preferredSlots,
    notes: b.notes, freeSeatReason: b.freeSeatReason, paymentMethod: b.paymentMethod, status: b.status, scheduledFor: b.scheduledFor,
  };
}

/** One free demo per person: same normalised email OR phone with a non-cancelled free_demo booking. */
export async function demoAlreadyUsed(db: ReturnType<typeof getDb>, email: string, phone: string | null): Promise<boolean> {
  const b = schema.bookings;
  const who = phone ? or(eq(b.emailNorm, normaliseEmail(email)), eq(b.phoneNorm, phone)) : eq(b.emailNorm, normaliseEmail(email));
  const rows = await db.select({ id: b.id }).from(b).where(and(eq(b.tier, "free_demo"), ne(b.status, "cancelled"), who)).limit(1);
  return rows.length > 0;
}

export async function handleCreateBooking(request: Request, env: E, ctx: Ctx): Promise<Response> {
  const body = await readBody(request);
  if (!body) return apiError(400, "bad_request", "Send the form as JSON.");
  const parsed = bookingSchema.safeParse(body);
  if (!parsed.success) return apiError(400, "validation_error", "Please fix the highlighted fields.", fieldErrors(parsed.error));
  const d = parsed.data;
  const service = getService(d.service);
  if (!service || !service.bookable || service.priceInr === null) return apiError(400, "validation_error", "Choose a service", { service: "Choose a service" });

  const tier: BookingTier = service.demo ? "free_demo" : d.tier!;
  let amount = 0;
  if (tier === "standard") amount = service.priceInr;
  else if (tier === "sliding") {
    const min = slidingMinimum(service.priceInr);
    if ((d.amount ?? 0) < min) return apiError(400, "validation_error", "Please fix the highlighted fields.", { amount: `The minimum is ${formatInr(min)} (20% of ${formatInr(service.priceInr)})` });
    if ((d.amount ?? 0) > service.priceInr) return apiError(400, "validation_error", "Please fix the highlighted fields.", { amount: `That's more than the standard price (${formatInr(service.priceInr)})` });
    amount = d.amount!;
  }

  const blocked = await verifyTurnstile(d.turnstileToken, env.TURNSTILE_SECRET_KEY, clientIp(request));
  if (!blocked.success) return apiError(403, "turnstile_failed", "Verification failed. Please refresh the page and try again.");

  const db = getDb(env.DB);
  const phoneNorm = normalisePhone(d.phone);
  if (tier === "free_demo" && (await demoAlreadyUsed(db, d.email, phoneNorm))) {
    return apiError(409, "demo_already_used", DEMO_ALREADY_USED);
  }

  const { status, paymentMethod } = initialState(tier, d.country);
  const slots = [d.slot1, d.slot2, d.slot3].filter((s): s is string => !!s && s.trim().length > 0).join("\n");
  let row: Booking | undefined;
  for (let attempt = 0; attempt < 5 && !row; attempt++) {
    try {
      [row] = await db.insert(schema.bookings).values({
        ref: generateRef(), serviceSlug: service.slug, tier, amountInr: amount, name: d.name, email: d.email, phone: d.phone ?? null,
        country: d.country, timezone: d.timezone, preferredSlots: slots, notes: d.notes,
        freeSeatReason: tier === "free_seat" ? d.freeSeatReason ?? null : null, status, paymentMethod,
        emailNorm: normaliseEmail(d.email), phoneNorm,
      }).returning();
    } catch (e) {
      if (!String(e).includes("UNIQUE")) throw e; // ref collision: try another
    }
  }
  if (!row) return apiError(500, "server_error", "Could not create the booking. Please try again.");

  const data = emailData(row);
  ctx.waitUntil(Promise.all([
    sendEmail(env, { to: row.email, ...bookingReceived(data, siteUrl(env)), tags: ["booking-received"] }),
    sendEmail(env, { to: env.FORWARD_TO_EMAIL, ...bookingAdminAlert(data, siteUrl(env)), replyTo: row.email, tags: ["booking-admin"] }),
  ]));
  const next = paymentMethod === "upi" || paymentMethod === "bank_transfer" ? `/mentorship/pay/${row.ref}` : `/mentorship/done/${row.ref}`;
  return json({ ok: true, ref: row.ref, status: row.status, next }, 201);
}

export async function getBookingByRef(env: E, ref: string): Promise<Booking | undefined> {
  const [row] = await getDb(env.DB).select().from(schema.bookings).where(eq(schema.bookings.ref, ref.toUpperCase())).limit(1);
  return row;
}

/** The only booking shape public pages may render (no email, no phone, no notes). */
export function publicBooking(b: Booking) {
  const service = getService(b.serviceSlug);
  return {
    ref: b.ref, serviceTitle: service?.title ?? b.serviceSlug, serviceSlug: b.serviceSlug, duration: service?.duration ?? "",
    tier: b.tier, tierLabel: tierLabel(b.tier), amountInr: b.amountInr, status: b.status, paymentMethod: b.paymentMethod,
    firstName: b.name.split(/\s+/)[0] ?? "", scheduledFor: b.scheduledFor, createdAt: b.createdAt,
  };
}
export type PublicBooking = ReturnType<typeof publicBooking>;

export async function handleSubmitPayment(request: Request, env: E, ctx: Ctx): Promise<Response> {
  const body = await readBody(request);
  if (!body) return apiError(400, "bad_request", "Send the form as JSON.");
  const parsed = paymentSchema.safeParse(body);
  if (!parsed.success) return apiError(400, "validation_error", "Please fix the highlighted fields.", fieldErrors(parsed.error));
  const t = await verifyTurnstile(parsed.data.turnstileToken, env.TURNSTILE_SECRET_KEY, clientIp(request));
  if (!t.success) return apiError(403, "turnstile_failed", "Verification failed. Please refresh the page and try again.");
  const booking = await getBookingByRef(env, parsed.data.ref);
  if (!booking) return apiError(404, "not_found", "We couldn't find that booking.");
  if (!canSubmitPayment(booking.status, booking.paymentMethod)) {
    return apiError(409, "wrong_state", booking.status === "payment_submitted" ? "A payment reference is already being checked for this booking." : "This booking isn't waiting for a payment.");
  }
  const bank = booking.paymentMethod === "bank_transfer";
  const value = bank ? normaliseBankRef(parsed.data.utr) : parsed.data.utr.replace(/\s/g, "");
  if (!bank && !UTR_PATTERN.test(value)) return apiError(400, "validation_error", "Please fix the highlighted fields.", { utr: "The UTR is the 12-digit number on your UPI receipt" });
  if (bank && !BANK_REF_PATTERN.test(value)) return apiError(400, "validation_error", "Please fix the highlighted fields.", { utr: "Enter the transfer reference from your bank (6–35 letters or digits)" });

  const db = getDb(env.DB);
  try {
    await db.batch([
      db.insert(schema.payments).values({
        bookingId: booking.id, provider: bank ? "bank_transfer" : "upi_manual", amountInr: booking.amountInr,
        utr: bank ? null : value, reference: bank ? value : null, status: "submitted",
      }),
      db.update(schema.bookings).set({ status: "payment_submitted" }).where(eq(schema.bookings.id, booking.id)),
    ]);
  } catch (e) {
    if (String(e).includes("UNIQUE")) {
      return apiError(409, "duplicate_reference", bank ? "That transfer reference has already been used for another booking." : "That UTR has already been used for another payment. Please check the number on your receipt.", { utr: "Already used" });
    }
    throw e;
  }
  const data = { ...emailData(booking), status: "payment_submitted" };
  ctx.waitUntil(sendEmail(env, { to: env.FORWARD_TO_EMAIL, ...bookingAdminAlert({ ...data, notes: `${bank ? "Transfer reference" : "UTR"}: ${value}\n\n${data.notes ?? ""}` }, siteUrl(env), "Payment to verify"), tags: ["payment-admin"] }));
  return json({ ok: true, next: `/mentorship/done/${booking.ref}` }, 200);
}

const actionBody = z.object({ scheduledFor: z.string().trim().max(120).optional(), confirmResend: z.boolean().optional() });

export async function handleBookingAction(request: Request, env: E, refRaw: string | undefined, actionRaw: string | undefined): Promise<Response> {
  const action = actionRaw as AdminAction;
  if (!ADMIN_ACTIONS.includes(action)) return apiError(404, "unknown_action", "Unknown action.");
  const booking = refRaw ? await getBookingByRef(env, refRaw) : undefined;
  if (!booking) return apiError(404, "not_found", "Booking not found.");
  const parsedBody = actionBody.safeParse((await readBody(request)) ?? {});
  const opts = parsedBody.success ? parsedBody.data : {};
  const to = nextStatus(action, booking);
  if (!to) return apiError(409, "wrong_state", `Can't ${action.replace("-", " ")} a booking that is “${booking.status}”.`);
  const db = getDb(env.DB);
  const now = new Date().toISOString();
  const b = schema.bookings;
  const p = schema.payments;
  const site = siteUrl(env);
  let email: { to: string; subject: string; html: string; text: string; tags: string[] } | null = null;

  if (action === "send-bank-details") {
    const bank = bankStatus(env);
    if (!bank.configured) return apiError(412, "bank_not_configured", `Bank details aren't configured (missing ${bank.missing.join(", ")}).`);
    if (booking.bankDetailsSends > 0 && !opts.confirmResend) return apiError(409, "confirm_resend", "Bank details were already sent. Confirm to resend.");
    const allowed = bankSendAllowed(booking.bankDetailsSends, booking.bankDetailsSentAt);
    if (!allowed.ok) return apiError(429, "rate_limited", allowed.reason!);
    const msg = bankDetailsEmail(emailData(booking), {
      accountName: env.BANK_ACCOUNT_NAME!, accountNumber: env.BANK_ACCOUNT_NUMBER!, accountType: env.BANK_ACCOUNT_TYPE!,
      bankName: env.BANK_NAME!, ifsc: env.BANK_IFSC!, swift: env.BANK_SWIFT || undefined,
    }, site);
    // Send first (synchronously) so the admin sees a real result; the details themselves are never stored or logged.
    const sent = await sendEmail(env, { to: booking.email, ...msg, tags: ["bank-details"] });
    if (!sent.ok) return apiError(502, "email_failed", "The email couldn't be sent. Nothing was changed; try again in a minute.");
    await db.update(b).set({ status: to, bankDetailsSentAt: now, bankDetailsSends: booking.bankDetailsSends + 1 }).where(eq(b.id, booking.id));
    return json({ ok: true, status: to, sends: booking.bankDetailsSends + 1 });
  }

  const scheduledFor = opts.scheduledFor || booking.scheduledFor || null;
  const updated = { ...booking, status: to, scheduledFor };
  if (action === "verify") {
    await db.batch([
      db.update(p).set({ status: "verified", verifiedAt: now }).where(and(eq(p.bookingId, booking.id), eq(p.status, "submitted"))),
      db.update(b).set({ status: to, confirmedAt: now, scheduledFor }).where(eq(b.id, booking.id)),
    ]);
    email = { to: booking.email, ...bookingConfirmed(emailData(updated), site), tags: ["booking-confirmed"] };
  } else if (action === "reject") {
    await db.batch([
      db.update(p).set({ status: "rejected" }).where(and(eq(p.bookingId, booking.id), eq(p.status, "submitted"))),
      db.update(b).set({ status: to }).where(eq(b.id, booking.id)),
    ]);
    email = { to: booking.email, ...paymentRejected(emailData(updated), site), tags: ["payment-rejected"] };
  } else if (action === "approve-free" || action === "confirm") {
    await db.update(b).set({ status: to, confirmedAt: now, scheduledFor }).where(eq(b.id, booking.id));
    email = { to: booking.email, ...bookingConfirmed(emailData(updated), site), tags: ["booking-confirmed"] };
  } else if (action === "decline") {
    await db.update(b).set({ status: to }).where(eq(b.id, booking.id));
    email = { to: booking.email, ...bookingDeclined(emailData(updated), site), tags: ["booking-declined"] };
  } else if (action === "cancel") {
    await db.update(b).set({ status: to }).where(eq(b.id, booking.id));
    email = { to: booking.email, ...bookingCancelled(emailData(updated), site), tags: ["booking-cancelled"] };
  }
  const sent = email ? await sendEmail(env, email) : null;
  return json({ ok: true, status: to, emailed: sent?.ok ?? false });
}

export async function listBookings(env: E, statuses?: string[]) {
  const db = getDb(env.DB);
  const b = schema.bookings;
  const q = db.select().from(b);
  const rows = statuses?.length ? await q.where(inArray(b.status, statuses as Booking["status"][])).orderBy(desc(b.id)).limit(500) : await q.orderBy(desc(b.id)).limit(500);
  return rows;
}

export async function paymentsFor(env: E, bookingId: number) {
  return getDb(env.DB).select().from(schema.payments).where(eq(schema.payments.bookingId, bookingId)).orderBy(desc(schema.payments.id));
}
