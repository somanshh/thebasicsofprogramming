import { describe, expect, it } from "vitest";
import { contactAdminAlert, esc, reviewAdminAlert, isInternational, mentorshipAutoReply } from "~/lib/email-templates";
import { resolveRecipient, sendEmail, TEST_RECIPIENT } from "~/lib/email";

describe("email", () => {
  it("escapes HTML in user content", () => {
    expect(esc("<script>&\"")).not.toContain("<script>");
    const r = contactAdminAlert({ id: 1, name: "<b>x</b>", email: "a@b.co", subject: "General", message: "<img src=x onerror=1>" }, "https://s.test");
    expect(r.html).not.toContain("<img src=x");
  });
  it("routes to the Resend test inbox in test mode", () => {
    expect(resolveRecipient("test", "someone@example.com")).toBe(TEST_RECIPIENT);
    expect(resolveRecipient("live", "someone@example.com")).toBe("someone@example.com");
  });
  it("does not call the network in log mode", async () => {
    let called = false;
    const r = await sendEmail({ EMAIL_MODE: "log" }, { to: "a@b.co", subject: "s", html: "h", text: "t" }, (async () => { called = true; return new Response("{}"); }) as typeof fetch);
    expect(called).toBe(false);
    expect(r.mode).toBe("log");
  });
  it("tags international requests and promises a 24h reply", () => {
    expect(isInternational("India")).toBe(false);
    expect(isInternational("Germany")).toBe(true);
    const r = mentorshipAutoReply({ name: "A", serviceTitle: "1:1 Session", tierLabel: "Standard", amountLabel: "₹699" }, "https://s.test");
    expect(r.text).toContain("24 hours");
  });
  it("alerts the owner about every new review, linking to moderation (§0f.8)", () => {
    const r = reviewAdminAlert({ id: 7, fullName: "Test Person", collegeOrCompany: "Example College", rating: 5, story: "<b>Clear</b> teaching.", topics: ["Python"] }, "https://s.test");
    expect(r.subject).toContain("New review pending");
    expect(r.text).toContain("https://s.test/admin/reviews");
    expect(r.html).not.toContain("<b>Clear</b>");
  });
});
