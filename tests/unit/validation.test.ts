import { describe, expect, it } from "vitest";
import { contactSchema, fieldErrors, mentorshipRequestSchema, testimonialSchema } from "~/lib/validation";

const T = "XXXX.DUMMY.TOKEN.XXXX";

describe("contactSchema", () => {
  it("accepts a valid message and normalises email", () => {
    const r = contactSchema.parse({ name: " Asha ", email: "ASHA@Example.com", subject: "General", message: "Hello there, a question.", turnstileToken: T });
    expect(r.name).toBe("Asha");
    expect(r.email).toBe("asha@example.com");
  });
  it("reports field errors", () => {
    const r = contactSchema.safeParse({ name: "", email: "nope", subject: "X", message: "short", turnstileToken: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error)).sort()).toEqual(["email", "message", "name", "subject", "turnstileToken"]);
  });
});

describe("mentorshipRequestSchema", () => {
  const base = { service: "one-on-one", name: "A", email: "a@b.co", country: "India", timezone: "Asia/Kolkata", preferredSlots: "Weekends", goal: "Understand recursion properly.", turnstileToken: T };
  it("requires an amount for sliding scale", () => {
    expect(mentorshipRequestSchema.safeParse({ ...base, tier: "sliding" }).success).toBe(false);
    expect(mentorshipRequestSchema.safeParse({ ...base, tier: "sliding", amount: 300 }).success).toBe(true);
  });
  it("requires a reason for a free seat", () => {
    expect(mentorshipRequestSchema.safeParse({ ...base, tier: "free_seat", freeSeatReason: "short" }).success).toBe(false);
    expect(mentorshipRequestSchema.safeParse({ ...base, tier: "free_seat", freeSeatReason: "I am a student and cannot pay right now." }).success).toBe(true);
  });
});

describe("testimonialSchema", () => {
  const ok = { fullName: "Asha Verma", displayPref: "full", email: "a@b.co", collegeOrCompany: "College", taughtFrom: "2024-01", taughtTo: "2024-03", topics: ["Python"], format: "one_on_one", rating: 5, story: "x".repeat(80), consent: true, turnstileToken: T };
  it("accepts a valid story", () => expect(testimonialSchema.safeParse(ok).success).toBe(true));
  it("rejects dates before teaching began and end before start", () => {
    expect(testimonialSchema.safeParse({ ...ok, taughtFrom: "2022-05" }).success).toBe(false);
    expect(testimonialSchema.safeParse({ ...ok, taughtTo: "2023-12" }).success).toBe(false);
  });
  it("rejects non-LinkedIn URLs and missing consent", () => {
    expect(testimonialSchema.safeParse({ ...ok, linkedinUrl: "https://evil.example/in/x" }).success).toBe(false);
    expect(testimonialSchema.safeParse({ ...ok, consent: false }).success).toBe(false);
  });
});
