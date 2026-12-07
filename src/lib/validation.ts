import { z } from "zod";

export const CONTACT_SUBJECTS = ["General", "Mentorship", "Workshop inquiry", "Collaboration", "Other"] as const;
export const TOPICS = ["Python", "C++", "Java", "C", "DSA", "UNIX/Linux", "Web development", "Databases", "Other"] as const;
export const FORMATS = ["one_on_one", "group", "workshop"] as const;
export const FORMAT_LABELS: Record<(typeof FORMATS)[number], string> = { one_on_one: "1:1", group: "Group", workshop: "Workshop" };
export const REQUEST_SERVICES = ["one-on-one", "four-session-pack", "group-session", "workshop"] as const;
export const BOOKING_SERVICES = ["free-demo", "one-on-one", "four-session-pack", "group-session"] as const;

const trimmed = (min: number, max: number, label: string) =>
  z.string({ required_error: `${label} is required` })
    .trim()
    .min(min, min <= 1 ? `${label} is required` : `${label} needs at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const email = z.string({ required_error: "Email is required" }).trim().toLowerCase().max(254).email("Enter a valid email address");
const turnstile = z.string({ required_error: "Please complete the verification" }).min(1, "Please complete the verification").max(4096);
const yyyymm = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use the month picker (YYYY-MM)");

export const contactSchema = z.object({
  name: trimmed(1, 100, "Name"),
  email,
  subject: z.enum(CONTACT_SUBJECTS, { errorMap: () => ({ message: "Choose a subject" }) }),
  message: trimmed(10, 5000, "Message"),
  turnstileToken: turnstile,
});
export type ContactInput = z.infer<typeof contactSchema>;

export const mentorshipRequestSchema = z
  .object({
    service: z.enum(REQUEST_SERVICES, { errorMap: () => ({ message: "Choose a service" }) }),
    tier: z.enum(["standard", "sliding", "free_seat"], { errorMap: () => ({ message: "Choose a pricing option" }) }),
    amount: z.coerce.number().int("Whole rupees only").positive().max(1_000_000).optional(),
    freeSeatReason: z.string().trim().max(1000, "At most 1000 characters").optional(),
    name: trimmed(1, 100, "Name"),
    email,
    country: trimmed(2, 60, "Country"),
    timezone: trimmed(1, 64, "Timezone"),
    preferredSlots: trimmed(3, 500, "Preferred times"),
    goal: trimmed(10, 2000, "Goal"),
    turnstileToken: turnstile,
  })
  .superRefine((v, ctx) => {
    if (v.service === "workshop") return; // quote only, tiers don't apply
    if (v.tier === "sliding" && v.amount === undefined) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter the amount you can pay" });
    }
    if (v.tier === "free_seat" && (!v.freeSeatReason || v.freeSeatReason.length < 20)) {
      ctx.addIssue({ code: "custom", path: ["freeSeatReason"], message: "A couple of sentences (20+ characters) helps me understand" });
    }
  });
export type MentorshipRequestInput = z.infer<typeof mentorshipRequestSchema>;

/** POST /api/bookings (§6.5). The price check against the service (sliding minimum) happens on the server. */
export const bookingSchema = z
  .object({
    service: z.enum(BOOKING_SERVICES, { errorMap: () => ({ message: "Choose a service" }) }),
    tier: z.enum(["standard", "sliding", "free_seat"], { errorMap: () => ({ message: "Choose a pricing option" }) }).optional(),
    amount: z.coerce.number().int("Whole rupees only").positive("Enter an amount").max(1_000_000).optional(),
    freeSeatReason: z.string().trim().max(1000, "At most 1000 characters").optional(),
    name: trimmed(1, 100, "Name"),
    email,
    phone: z.string().trim().max(20, "At most 20 characters").regex(/^\+?[\d\s()-]{7,20}$/, "Enter a valid phone number").optional().or(z.literal("").transform(() => undefined)),
    country: trimmed(2, 60, "Country"),
    timezone: trimmed(1, 64, "Timezone"),
    slot1: trimmed(3, 120, "First preferred time"),
    slot2: z.string().trim().max(120).optional(),
    slot3: z.string().trim().max(120).optional(),
    notes: trimmed(10, 2000, "Goal"),
    turnstileToken: turnstile,
  })
  .superRefine((v, ctx) => {
    if (v.service === "free-demo") return;
    if (!v.tier) ctx.addIssue({ code: "custom", path: ["tier"], message: "Choose a pricing option" });
    if (v.tier === "sliding" && v.amount === undefined) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter the amount you can pay" });
    if (v.tier === "free_seat" && (!v.freeSeatReason || v.freeSeatReason.length < 20)) {
      ctx.addIssue({ code: "custom", path: ["freeSeatReason"], message: "A couple of sentences (20+ characters) helps me understand" });
    }
    if (/^(india|in|bharat|ind)$/i.test(v.country.trim()) && !v.phone) {
      ctx.addIssue({ code: "custom", path: ["phone"], message: "Phone is required in India (optional elsewhere)" });
    }
  });
export type BookingInput = z.infer<typeof bookingSchema>;

/** POST /api/payments/utr: a 12-digit UPI UTR, or a bank-transfer reference (validated against the booking's method). */
export const paymentSchema = z.object({
  ref: z.string().trim().toUpperCase().regex(/^TBOP-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{6}$/, "Invalid booking reference"),
  utr: z.string().trim().max(40, "Too long").min(1, "Enter the reference from your payment app or bank"),
  turnstileToken: turnstile,
});

const linkedin = z
  .string()
  .trim()
  .max(300)
  .url("Enter a full URL")
  .refine((u) => /^https:\/\/([a-z]{2,3}\.)?(www\.)?linkedin\.com\//i.test(u), "Use your linkedin.com profile URL");

export function currentYyyymm(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const testimonialSchema = z
  .object({
    fullName: trimmed(2, 100, "Full name"),
    displayPref: z.enum(["full", "first_initial"]),
    email,
    collegeOrCompany: trimmed(2, 150, "College or company"),
    courseAndYear: z.string().trim().max(100).optional().transform((v) => v || undefined),
    taughtFrom: yyyymm,
    taughtTo: yyyymm.optional().nullable(),
    ongoing: z.boolean().optional(),
    topics: z.array(z.enum(TOPICS)).min(1, "Pick at least one topic").max(TOPICS.length),
    otherTopic: z.string().trim().max(40).optional(),
    format: z.enum(FORMATS, { errorMap: () => ({ message: "Choose a format" }) }),
    rating: z.coerce.number().int().min(1, "Choose a rating").max(5),
    story: trimmed(60, 1200, "Your story"),
    linkedinUrl: z.union([linkedin, z.literal("")]).optional().transform((v) => v || undefined),
    consent: z.literal(true, { errorMap: () => ({ message: "Please confirm we may show your review" }) }),
    turnstileToken: turnstile,
  })
  .superRefine((v, ctx) => {
    const now = currentYyyymm();
    if (v.taughtFrom > now) ctx.addIssue({ code: "custom", path: ["taughtFrom"], message: "That month is in the future" });
    if (v.taughtFrom < "2023-01") ctx.addIssue({ code: "custom", path: ["taughtFrom"], message: "Teaching started in January 2023" });
    if (!v.ongoing) {
      if (!v.taughtTo) ctx.addIssue({ code: "custom", path: ["taughtTo"], message: "Pick an end month, or tick “ongoing”" });
      else if (v.taughtTo < v.taughtFrom) ctx.addIssue({ code: "custom", path: ["taughtTo"], message: "End month is before the start" });
      else if (v.taughtTo > now) ctx.addIssue({ code: "custom", path: ["taughtTo"], message: "That month is in the future" });
    }
    if (v.topics.includes("Other") && !v.otherTopic) {
      ctx.addIssue({ code: "custom", path: ["otherTopic"], message: "Tell us the other topic" });
    }
  });
export type TestimonialInput = z.infer<typeof testimonialSchema>;

export const loginSchema = z.object({
  password: z.string().min(1, "Password is required").max(200),
  turnstileToken: turnstile,
});

/** Flatten Zod issues into { field: message } (first message per field). */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

/** Explainer feedback (<WasThisClear>): no Turnstile; the slug is checked against published explainers. */
export const feedbackSchema = z.object({
  slug: z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/, "Unknown explainer"),
  helpful: z.union([z.boolean(), z.literal(0), z.literal(1)]).transform((v) => (v === true || v === 1 ? 1 : 0)),
});

export const NEWSLETTER_SOURCES = ["footer", "home", "explainer", "learn", "other"] as const;
export const newsletterSchema = z.object({
  email,
  source: z.enum(NEWSLETTER_SOURCES).catch("other").default("other"),
  turnstileToken: turnstile,
});
/** Confirm/unsubscribe tokens: 32 random bytes, base64url (43 chars). */
export const tokenSchema = z.string().trim().regex(/^[A-Za-z0-9_-]{32,64}$/);
