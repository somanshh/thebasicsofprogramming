/**
 * CSV export helpers (RFC 4180). Cells that a spreadsheet would treat as a formula
 * (starting with = + - @, tab or CR) are prefixed with a single quote to block CSV injection.
 */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "string" ? v : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  const cols = columns ?? (rows[0] ? Object.keys(rows[0]) : []);
  const lines = [cols.map(csvCell).join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))];
  return lines.join("\r\n") + "\r\n";
}

/**
 * Every exportable table and the columns that leave the database.
 * Newsletter tokens never leave: they are what lets someone confirm or unsubscribe.
 */
export const EXPORTS: Record<string, { table: string; columns: string[] }> = {
  testimonials: { table: "testimonials", columns: ["id", "created_at", "full_name", "display_pref", "email", "college_or_company", "course_and_year", "taught_from", "taught_to", "topics", "format", "rating", "story", "linkedin_url", "consent_public", "status", "featured", "approved_at"] },
  contact_messages: { table: "contact_messages", columns: ["id", "created_at", "name", "email", "subject", "message", "status"] },
  bookings: { table: "bookings", columns: ["id", "ref", "created_at", "service_slug", "tier", "amount_inr", "name", "email", "phone", "country", "timezone", "preferred_slots", "notes", "free_seat_reason", "status", "payment_method", "scheduled_for", "confirmed_at", "bank_details_sent_at", "bank_details_sends"] },
  payments: { table: "payments", columns: ["id", "booking_id", "created_at", "provider", "amount_inr", "utr", "reference", "status", "verified_at"] },
  newsletter_subscribers: { table: "newsletter_subscribers", columns: ["id", "email", "created_at", "status", "confirmed_at", "source"] },
  explainer_feedback: { table: "explainer_feedback", columns: ["id", "created_at", "slug", "helpful"] },
};
