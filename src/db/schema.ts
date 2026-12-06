import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const createdAt = () => text("created_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

export const testimonials = sqliteTable(
  "testimonials",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    createdAt: createdAt(),
    fullName: text("full_name").notNull(),
    displayPref: text("display_pref", { enum: ["full", "first_initial"] }).notNull(),
    email: text("email").notNull(),
    collegeOrCompany: text("college_or_company").notNull(),
    courseAndYear: text("course_and_year"),
    taughtFrom: text("taught_from").notNull(),
    taughtTo: text("taught_to"),
    topics: text("topics").notNull(),
    format: text("format", { enum: ["one_on_one", "group", "workshop"] }).notNull(),
    rating: integer("rating").notNull(),
    story: text("story").notNull(),
    linkedinUrl: text("linkedin_url"),
    consentPublic: integer("consent_public").notNull(),
    status: text("status", { enum: ["pending", "approved", "hidden"] }).notNull().default("pending"),
    featured: integer("featured").notNull().default(0),
    approvedAt: text("approved_at"),
  },
  (t) => [
    index("testimonials_status_featured_idx").on(t.status, t.featured),
    check("testimonials_display_pref_ck", sql`${t.displayPref} IN ('full','first_initial')`),
    check("testimonials_format_ck", sql`${t.format} IN ('one_on_one','group','workshop')`),
    check("testimonials_rating_ck", sql`${t.rating} BETWEEN 1 AND 5`),
    check("testimonials_consent_ck", sql`${t.consentPublic} = 1`),
    check("testimonials_status_ck", sql`${t.status} IN ('pending','approved','hidden')`),
  ],
);

export const contactMessages = sqliteTable(
  "contact_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    createdAt: createdAt(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: text("status", { enum: ["new", "replied"] }).notNull().default("new"),
  },
  (t) => [
    index("contact_messages_status_idx").on(t.status),
    check("contact_messages_status_ck", sql`${t.status} IN ('new','replied')`),
  ],
);

export const bookings = sqliteTable(
  "bookings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ref: text("ref").notNull().unique(),
    createdAt: createdAt(),
    serviceSlug: text("service_slug").notNull(),
    tier: text("tier", { enum: ["standard", "sliding", "free_seat"] }).notNull(),
    amountInr: integer("amount_inr").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    country: text("country").notNull(),
    timezone: text("timezone"),
    preferredSlots: text("preferred_slots"),
    notes: text("notes"),
    freeSeatReason: text("free_seat_reason"),
    status: text("status", {
      enum: ["pending_payment", "payment_submitted", "confirmed", "cancelled", "free_seat_requested"],
    }).notNull(),
  },
  (t) => [
    index("bookings_status_idx").on(t.status),
    check("bookings_tier_ck", sql`${t.tier} IN ('standard','sliding','free_seat')`),
    check(
      "bookings_status_ck",
      sql`${t.status} IN ('pending_payment','payment_submitted','confirmed','cancelled','free_seat_requested')`,
    ),
  ],
);

export const payments = sqliteTable(
  "payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    bookingId: integer("booking_id")
      .notNull()
      .references(() => bookings.id),
    createdAt: createdAt(),
    provider: text("provider").notNull().default("upi_manual"),
    amountInr: integer("amount_inr").notNull(),
    utr: text("utr").unique(),
    status: text("status", { enum: ["submitted", "verified", "rejected"] }).notNull(),
    verifiedAt: text("verified_at"),
  },
  (t) => [
    index("payments_booking_idx").on(t.bookingId),
    check("payments_status_ck", sql`${t.status} IN ('submitted','verified','rejected')`),
  ],
);

export const newsletterSubscribers = sqliteTable(
  "newsletter_subscribers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull().unique(),
    createdAt: createdAt(),
    status: text("status", { enum: ["pending", "confirmed", "unsubscribed"] }).notNull(),
    confirmToken: text("confirm_token").notNull().unique(),
    confirmedAt: text("confirmed_at"),
    source: text("source"),
  },
  (t) => [check("newsletter_status_ck", sql`${t.status} IN ('pending','confirmed','unsubscribed')`)],
);

export const explainerFeedback = sqliteTable(
  "explainer_feedback",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    createdAt: createdAt(),
    slug: text("slug").notNull(),
    helpful: integer("helpful").notNull(),
  },
  (t) => [
    index("explainer_feedback_slug_idx").on(t.slug),
    check("explainer_feedback_helpful_ck", sql`${t.helpful} IN (0,1)`),
  ],
);

export type Testimonial = typeof testimonials.$inferSelect;
export type ContactMessage = typeof contactMessages.$inferSelect;
