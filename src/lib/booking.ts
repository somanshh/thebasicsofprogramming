/**
 * Booking rules (SPEC §6.5, §0d.5, §0d.10): pure functions, unit-tested in tests/unit/booking.test.ts.
 */
import type { BookingTier } from "~/config/services";

/** Unambiguous base32 (no 0/O, 1/I/L, U). 6 chars → 31^6 ≈ 887M refs. */
export const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const REF_PATTERN = /^TBOP-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{6}$/;

export function generateRef(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const out: string[] = [];
  // Rejection sampling keeps the distribution uniform (256 isn't a multiple of 30).
  const limit = 256 - (256 % REF_ALPHABET.length);
  while (out.length < 6) {
    for (const b of random(12)) {
      if (b < limit && out.length < 6) out.push(REF_ALPHABET[b % REF_ALPHABET.length]!);
    }
  }
  return `TBOP-${out.join("")}`;
}

export const normaliseEmail = (email: string) => email.trim().toLowerCase();
/** Digits only, last 10 (so +91 98xxxxxxxx and 098xxxxxxxx match). Null when fewer than 7 digits. */
export function normalisePhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 7) return null;
  return digits.slice(-10);
}

export function isIndia(country: string): boolean {
  return /^(india|in|bharat|ind)$/i.test(country.trim());
}

export type BookingStatus =
  | "pending_payment" | "payment_submitted" | "confirmed" | "cancelled" | "free_seat_requested"
  | "pending_confirmation" | "declined" | "awaiting_bank_details" | "bank_details_sent";
export type PaymentMethod = "upi" | "bank_transfer" | "none";

/** Where a new booking starts. */
export function initialState(tier: BookingTier, country: string): { status: BookingStatus; paymentMethod: PaymentMethod } {
  if (tier === "free_demo") return { status: "pending_confirmation", paymentMethod: "none" };
  if (tier === "free_seat") return { status: "free_seat_requested", paymentMethod: "none" };
  if (!isIndia(country)) return { status: "awaiting_bank_details", paymentMethod: "bank_transfer" };
  return { status: "pending_payment", paymentMethod: "upi" };
}

export type AdminAction = "verify" | "reject" | "approve-free" | "confirm" | "decline" | "cancel" | "send-bank-details";
export const ADMIN_ACTIONS: readonly AdminAction[] = ["verify", "reject", "approve-free", "confirm", "decline", "cancel", "send-bank-details"];

/** The state machine: which admin action is allowed from which status, and where it leads. */
export function nextStatus(action: AdminAction, b: { status: BookingStatus; tier: BookingTier; paymentMethod: PaymentMethod }): BookingStatus | null {
  switch (action) {
    case "verify": return b.status === "payment_submitted" ? "confirmed" : null;
    case "reject": return b.status === "payment_submitted" ? (b.paymentMethod === "bank_transfer" ? "bank_details_sent" : "pending_payment") : null;
    case "approve-free": return b.status === "free_seat_requested" ? "confirmed" : null;
    case "confirm": return b.status === "pending_confirmation" ? "confirmed" : null;
    case "decline": return b.status === "pending_confirmation" || b.status === "free_seat_requested" ? "declined" : null;
    case "send-bank-details":
      return b.paymentMethod === "bank_transfer" && (b.status === "awaiting_bank_details" || b.status === "bank_details_sent") ? "bank_details_sent" : null;
    case "cancel": return b.status === "cancelled" || b.status === "declined" ? null : "cancelled";
  }
}

/** Statuses where the student can submit a payment reference on /mentorship/pay/[ref]. */
export function canSubmitPayment(status: BookingStatus, method: PaymentMethod): boolean {
  return (method === "upi" && status === "pending_payment") || (method === "bank_transfer" && status === "bank_details_sent");
}

export const UTR_PATTERN = /^\d{12}$/;
/** Bank transfer references vary by bank: 6–35 letters/digits (dashes and slashes allowed), normalised to upper case. */
export const BANK_REF_PATTERN = /^[A-Z0-9][A-Z0-9/-]{5,34}$/;
export const normaliseBankRef = (s: string) => s.trim().toUpperCase().replace(/\s+/g, "");

/** upi://pay deep link (NPCI linking spec): payee, name, amount with 2 decimals, INR, note = booking ref. */
export function upiLink(p: { upiId: string; payeeName: string; amountInr: number; ref: string }): string {
  const q = [
    `pa=${encodeURIComponent(p.upiId)}`,
    `pn=${encodeURIComponent(p.payeeName)}`,
    `am=${p.amountInr.toFixed(2)}`,
    "cu=INR",
    `tn=${encodeURIComponent(p.ref)}`,
  ];
  return `upi://pay?${q.join("&")}`;
}

// ---- Bank details (§0d.10): only from Worker secrets, never stored or logged. ----
export interface BankEnv {
  BANK_ACCOUNT_NAME?: string; BANK_ACCOUNT_NUMBER?: string; BANK_ACCOUNT_TYPE?: string;
  BANK_NAME?: string; BANK_IFSC?: string; BANK_SWIFT?: string;
}
export const REQUIRED_BANK_KEYS = ["BANK_ACCOUNT_NAME", "BANK_ACCOUNT_NUMBER", "BANK_ACCOUNT_TYPE", "BANK_NAME", "BANK_IFSC"] as const;

export function bankStatus(env: BankEnv): { configured: boolean; missing: string[]; last4: string | null; hasSwift: boolean } {
  const missing = REQUIRED_BANK_KEYS.filter((k) => !(env[k] ?? "").trim());
  const num = (env.BANK_ACCOUNT_NUMBER ?? "").replace(/\s/g, "");
  return { configured: missing.length === 0, missing: [...missing], last4: num.length >= 4 ? num.slice(-4) : null, hasSwift: !!(env.BANK_SWIFT ?? "").trim() };
}

/** Resend rules: at most 3 sends per booking, and at least 10 minutes apart. */
export const BANK_SEND_MAX = 3;
export const BANK_SEND_GAP_MS = 10 * 60 * 1000;
export function bankSendAllowed(sends: number, lastSentAt: string | null, now = Date.now()): { ok: boolean; reason?: string } {
  if (sends >= BANK_SEND_MAX) return { ok: false, reason: `Bank details were already sent ${sends} times for this booking.` };
  if (lastSentAt && now - Date.parse(lastSentAt) < BANK_SEND_GAP_MS) return { ok: false, reason: "Bank details were sent less than 10 minutes ago. Please wait before resending." };
  return { ok: true };
}

export const STATUS_LABELS: Record<BookingStatus, string> = {
  pending_payment: "Waiting for payment",
  payment_submitted: "Payment submitted, being checked",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  free_seat_requested: "Free seat requested",
  pending_confirmation: "Waiting for a time",
  declined: "Not scheduled",
  awaiting_bank_details: "Bank details on the way",
  bank_details_sent: "Bank details sent",
};
