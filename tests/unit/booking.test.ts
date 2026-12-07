import { describe, expect, it } from "vitest";
import {
  bankSendAllowed, bankStatus, BANK_SEND_GAP_MS, canSubmitPayment, generateRef, initialState, nextStatus, normaliseBankRef,
  normaliseEmail, normalisePhone, REF_ALPHABET, REF_PATTERN, upiLink, UTR_PATTERN, type BookingStatus,
} from "~/lib/booking";
import { bankDetailsEmail, bookingAdminAlert, bookingReceived, type BookingEmailData } from "~/lib/email-templates";
import { BOOKABLE, formatInr, SERVICES } from "~/config/services";

describe("booking refs", () => {
  it("uses only the unambiguous alphabet", () => {
    expect(REF_ALPHABET).not.toMatch(/[01ILOU]/);
    for (let i = 0; i < 200; i++) expect(generateRef()).toMatch(REF_PATTERN);
  });
  it("10,000 refs are unique", () => {
    const set = new Set(Array.from({ length: 10_000 }, () => generateRef()));
    expect(set.size).toBe(10_000);
  });
  it("rejects biased bytes (rejection sampling)", () => {
    let call = 0;
    const ref = generateRef((n) => (call++ === 0 ? new Uint8Array(n).fill(255) : new Uint8Array(n).fill(0)));
    expect(ref).toBe("TBOP-222222");
  });
});

describe("normalisers", () => {
  it("emails compare case-insensitively", () => expect(normaliseEmail("  Asha@Example.COM ")).toBe("asha@example.com"));
  it("phones match across +91 / 0 prefixes", () => {
    expect(normalisePhone("+91 98765 43210")).toBe("9876543210");
    expect(normalisePhone("098765-43210")).toBe("9876543210");
    expect(normalisePhone("123")).toBeNull();
    expect(normalisePhone(undefined)).toBeNull();
  });
  it("bank refs are upper-cased without spaces", () => expect(normaliseBankRef(" abc 123456 ")).toBe("ABC123456"));
  it("UTR is exactly 12 digits", () => {
    expect(UTR_PATTERN.test("123456789012")).toBe(true);
    expect(UTR_PATTERN.test("12345678901")).toBe(false);
  });
});

describe("state machine", () => {
  it("starts in the right state", () => {
    expect(initialState("free_demo", "India")).toEqual({ status: "pending_confirmation", paymentMethod: "none" });
    expect(initialState("free_seat", "India")).toEqual({ status: "free_seat_requested", paymentMethod: "none" });
    expect(initialState("standard", "India")).toEqual({ status: "pending_payment", paymentMethod: "upi" });
    expect(initialState("sliding", "Canada")).toEqual({ status: "awaiting_bank_details", paymentMethod: "bank_transfer" });
    expect(initialState("free_demo", "Canada").paymentMethod).toBe("none");
  });
  it("UPI: submit → verify → confirmed; reject goes back to pending_payment", () => {
    const b = { tier: "standard" as const, paymentMethod: "upi" as const };
    expect(canSubmitPayment("pending_payment", "upi")).toBe(true);
    expect(nextStatus("verify", { ...b, status: "payment_submitted" })).toBe("confirmed");
    expect(nextStatus("reject", { ...b, status: "payment_submitted" })).toBe("pending_payment");
    expect(nextStatus("verify", { ...b, status: "pending_payment" })).toBeNull();
  });
  it("bank transfer: details → submit → verify; reject returns to bank_details_sent", () => {
    const b = { tier: "standard" as const, paymentMethod: "bank_transfer" as const };
    expect(canSubmitPayment("awaiting_bank_details", "bank_transfer")).toBe(false);
    expect(nextStatus("send-bank-details", { ...b, status: "awaiting_bank_details" })).toBe("bank_details_sent");
    expect(canSubmitPayment("bank_details_sent", "bank_transfer")).toBe(true);
    expect(nextStatus("reject", { ...b, status: "payment_submitted" })).toBe("bank_details_sent");
    expect(nextStatus("send-bank-details", { tier: "standard", paymentMethod: "upi", status: "pending_payment" })).toBeNull();
  });
  it("demos and free seats are confirmed or declined, never paid", () => {
    expect(nextStatus("confirm", { tier: "free_demo", paymentMethod: "none", status: "pending_confirmation" })).toBe("confirmed");
    expect(nextStatus("decline", { tier: "free_demo", paymentMethod: "none", status: "pending_confirmation" })).toBe("declined");
    expect(nextStatus("approve-free", { tier: "free_seat", paymentMethod: "none", status: "free_seat_requested" })).toBe("confirmed");
    expect(canSubmitPayment("pending_confirmation", "none")).toBe(false);
  });
  it("cancel works from anything except cancelled/declined", () => {
    const all: BookingStatus[] = ["pending_payment", "payment_submitted", "confirmed", "free_seat_requested", "pending_confirmation", "awaiting_bank_details", "bank_details_sent"];
    for (const s of all) expect(nextStatus("cancel", { tier: "standard", paymentMethod: "upi", status: s })).toBe("cancelled");
    expect(nextStatus("cancel", { tier: "standard", paymentMethod: "upi", status: "cancelled" })).toBeNull();
    expect(nextStatus("cancel", { tier: "free_demo", paymentMethod: "none", status: "declined" })).toBeNull();
  });
});

describe("UPI link", () => {
  it("has payee, 2-decimal amount, INR and the ref as the note", () => {
    const u = upiLink({ upiId: "test-payee@upi", payeeName: "Test Payee", amountInr: 499, ref: "TBOP-ABC234" });
    expect(u).toBe("upi://pay?pa=test-payee%40upi&pn=Test%20Payee&am=499.00&cu=INR&tn=TBOP-ABC234");
  });
});

describe("bank details", () => {
  const fake = { BANK_ACCOUNT_NAME: "TEST ACCOUNT", BANK_ACCOUNT_NUMBER: "000000001234", BANK_ACCOUNT_TYPE: "Savings", BANK_NAME: "Example Test Bank", BANK_IFSC: "TEST0000001" };
  it("reports configured + last 4 only", () => {
    expect(bankStatus(fake)).toEqual({ configured: true, missing: [], last4: "1234", hasSwift: false });
    expect(bankStatus({ ...fake, BANK_IFSC: " " }).missing).toEqual(["BANK_IFSC"]);
  });
  it("allows at most 3 sends, 10 minutes apart", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    expect(bankSendAllowed(0, null, now).ok).toBe(true);
    expect(bankSendAllowed(1, new Date(now - 60_000).toISOString(), now).ok).toBe(false);
    expect(bankSendAllowed(1, new Date(now - BANK_SEND_GAP_MS - 1).toISOString(), now).ok).toBe(true);
    expect(bankSendAllowed(3, null, now).ok).toBe(false);
  });
  const data: BookingEmailData = { ref: "TBOP-ABC234", serviceTitle: "1:1 session", tier: "standard", tierLabel: "Standard", amountInr: 1500, name: "Sam Lee", email: "sam@example.com", country: "Canada", paymentMethod: "bank_transfer", status: "awaiting_bank_details" };
  it("bank email includes the details, the ref, and SWIFT only when set", () => {
    const bank = { accountName: "TEST ACCOUNT", accountNumber: "000000001234", accountType: "Savings", bankName: "Example Test Bank", ifsc: "TEST0000001" };
    const r = bankDetailsEmail(data, bank, "https://s.test");
    expect(r.text).toContain("000000001234");
    expect(r.text).toContain("TBOP-ABC234");
    expect(r.text).not.toMatch(/SWIFT\/BIC: /);
    expect(bankDetailsEmail(data, { ...bank, swift: "TESTINBBXXX" }, "https://s.test").text).toContain("TESTINBBXXX");
  });
  it("other booking emails never contain bank details", () => {
    for (const r of [bookingReceived(data, "https://s.test"), bookingAdminAlert(data, "https://s.test")]) {
      expect(r.html + r.text).not.toContain("000000001234");
    }
    expect(bookingAdminAlert(data, "https://s.test").subject).toContain("[INTERNATIONAL]");
  });
});

describe("services", () => {
  it("lists the free demo first, at ₹0, shown as Free", () => {
    expect(SERVICES[0]!.slug).toBe("free-demo");
    expect(SERVICES[0]!.priceInr).toBe(0);
    expect(formatInr(0)).toBe("Free");
    expect(BOOKABLE.map((s) => s.slug)).toContain("free-demo");
  });
  it("never calls the demo a trial", () => {
    expect(JSON.stringify(SERVICES)).not.toMatch(/trial/i);
  });
});
