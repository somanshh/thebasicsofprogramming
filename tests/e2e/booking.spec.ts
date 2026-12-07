import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Full booking flows (§6.5, §0d.5, §0d.10). Local/staging only: Turnstile test keys, Resend in log mode, fake bank secrets.
test.skip(() => /thebasicsofprogramming\.com/.test(process.env.E2E_BASE_URL ?? ""), "not on production");

const waitTurnstile = (page: Page) => expect(page.locator('#booking-form input[name="cf-turnstile-response"], #pay-form input[name="cf-turnstile-response"]').first()).toHaveValue(/.+/, { timeout: 20_000 });
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const utr = () => String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 900) + 100);

async function fillBasics(page: Page, o: { email: string; phone?: string; country?: string }) {
  await page.fill("#f-name", "[TEST] E2E Booker");
  await page.fill("#f-email", o.email);
  if (o.country) await page.fill("#f-country", o.country);
  await page.fill("#f-phone", o.phone ?? "");
  await page.fill("#f-slot1", "Mon 7pm IST");
  await page.fill("#f-notes", "[TEST] Automated booking check: understand recursion.");
}
async function submitBooking(page: Page) {
  await waitTurnstile(page);
  await page.locator("#booking-form [type=submit]").click();
}
async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.fill("#f-password", process.env.E2E_ADMIN_PASSWORD ?? "local-admin-password");
  await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, { timeout: 20_000 });
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/admin");
}
async function adminAct(page: Page, ref: string, name: RegExp, scheduled?: string) {
  await page.goto(`/admin/bookings/${ref}`);
  if (scheduled) await page.fill("#scheduled-for", scheduled);
  page.once("dialog", (d) => d.accept());
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name }).first().click()]);
}
const refFromUrl = (url: string) => url.match(/TBOP-[A-Z0-9]{6}/)![0];

test("standard UPI booking: QR + upi:// link → UTR → admin verify → confirmed", async ({ page, browser }) => {
  await page.goto("/mentorship/book/one-on-one");
  await fillBasics(page, { email: `upi${uniq()}@example.com`, phone: "+91 90000 12345" });
  await submitBooking(page);
  await page.waitForURL(/\/mentorship\/pay\/TBOP-/);
  const ref = refFromUrl(page.url());
  await expect(page.locator("[data-upi-qr] svg")).toBeVisible();
  const href = await page.locator("[data-upi-link]").getAttribute("href");
  expect(href).toMatch(/^upi:\/\/pay\?pa=[^&]+&pn=[^&]+&am=\d+\.00&cu=INR&tn=/);
  expect(href).toContain(`tn=${ref}`);
  const code = utr();
  await page.fill("#f-utr", code);
  await waitTurnstile(page);
  await page.locator("#pay-form [type=submit]").click();
  await page.waitForURL(`**/mentorship/done/${ref}`);
  await expect(page.locator("[data-done-title]")).toContainText(/checking|submitted/i);

  // The same UTR on a second booking is refused.
  await page.goto("/mentorship/book/one-on-one");
  await fillBasics(page, { email: `upi${uniq()}@example.com`, phone: "+91 90000 12346" });
  await submitBooking(page);
  await page.waitForURL(/\/mentorship\/pay\/TBOP-/);
  await page.fill("#f-utr", code);
  await waitTurnstile(page);
  await page.locator("#pay-form [type=submit]").click();
  await expect(page.locator('[data-error-for="utr"]')).toContainText(/already/i);

  const admin = await (await browser.newContext()).newPage();
  await adminLogin(admin);
  await admin.goto(`/admin/bookings/${ref}`);
  await expect(admin.locator("[data-utr]")).toContainText(code);
  await adminAct(admin, ref, /verify/i, "Tue 7pm IST");
  await expect(admin.locator("[data-admin-booking-status]")).toHaveAttribute("data-admin-booking-status", "confirmed");
  await page.goto(`/mentorship/done/${ref}`);
  await expect(page.locator("[data-done-title]")).toContainText(/confirmed/i);
});

test("public booking pages never show the booker's email or phone", async ({ page }) => {
  const email = `private${uniq()}@example.com`;
  await page.goto("/mentorship/book/one-on-one");
  await fillBasics(page, { email, phone: "+91 98888 77777" });
  await submitBooking(page);
  await page.waitForURL(/\/mentorship\/pay\/TBOP-/);
  const ref = refFromUrl(page.url());
  for (const u of [`/mentorship/pay/${ref}`, `/mentorship/done/${ref}`]) {
    const html = await (await page.request.get(u)).text();
    expect(html).not.toContain(email);
    expect(html).not.toContain("98888");
  }
});

test("sliding scale below the minimum is rejected inline", async ({ page }) => {
  await page.goto("/mentorship/book/one-on-one");
  await page.locator('input[name="tier"][value="sliding"]').check();
  await page.fill("#f-amount", "1");
  await fillBasics(page, { email: `slide${uniq()}@example.com`, phone: "+91 90000 22222" });
  await submitBooking(page);
  await expect(page.locator('[data-error-for="amount"]')).not.toBeEmpty();
  await expect(page).toHaveURL(/\/book\//);
});

test("free seat → admin approves → confirmed", async ({ page, browser }) => {
  await page.goto("/mentorship/book/one-on-one");
  await page.locator('input[name="tier"][value="free_seat"]').check();
  await page.fill("#f-freeSeatReason", "[TEST] I'm a student and can't pay right now, but I really want to learn.");
  await fillBasics(page, { email: `seat${uniq()}@example.com`, phone: "+91 90000 33333" });
  await submitBooking(page);
  await page.waitForURL(/\/mentorship\/done\/TBOP-/);
  const ref = refFromUrl(page.url());
  const admin = await (await browser.newContext()).newPage();
  await adminLogin(admin);
  await adminAct(admin, ref, /approve/i, "Thu 6pm IST");
  await expect(admin.locator("[data-admin-booking-status]")).toHaveAttribute("data-admin-booking-status", "confirmed");
});

test("free demo: booked once, a repeat with the same email is refused with the regular options", async ({ page, browser }) => {
  const email = `demo${uniq()}@example.com`;
  await page.goto("/mentorship/book/free-demo");
  await expect(page.locator("main")).not.toContainText(/trial/i);
  await fillBasics(page, { email, phone: `+91 9${uniq().slice(-9)}` });
  await submitBooking(page);
  await page.waitForURL(/\/mentorship\/done\/TBOP-/);
  const ref = refFromUrl(page.url());
  await expect(page.locator("[data-done-title]")).toBeVisible();

  await page.goto("/mentorship/book/free-demo");
  await fillBasics(page, { email: email.toUpperCase(), phone: `+91 9${uniq().slice(-9)}` });
  await submitBooking(page);
  await expect(page.locator("[data-demo-used]")).toBeVisible();
  await expect(page.locator("[data-demo-used]")).toContainText(/already had your free demo/i);
  await expect(page.locator("#booking-form [data-form-status]")).toBeEmpty();

  const admin = await (await browser.newContext()).newPage();
  await adminLogin(admin);
  await adminAct(admin, ref, /^confirm/i, "Fri 5pm IST");
  await expect(admin.locator("[data-admin-booking-status]")).toHaveAttribute("data-admin-booking-status", "confirmed");
});

test("international: bank details sent by admin → reference → verify → confirmed", async ({ page, browser }) => {
  await page.goto("/mentorship/book/one-on-one");
  await page.locator("[data-outside-india]").check();
  await fillBasics(page, { email: `intl${uniq()}@example.com`, country: "Canada" });
  await submitBooking(page);
  await page.waitForURL(/\/mentorship\/pay\/TBOP-/);
  const ref = refFromUrl(page.url());
  await expect(page.locator("[data-bank-waiting]")).toBeVisible();
  await expect(page.locator("[data-upi-qr]")).toHaveCount(0);
  expect(await page.content()).not.toContain("000000001234");

  const admin = await (await browser.newContext()).newPage();
  await adminLogin(admin);
  await admin.goto(`/admin/bookings/${ref}`);
  await expect(admin.locator("[data-bank-config]")).toContainText("••1234");
  expect(await admin.content()).not.toContain("000000001234");
  await adminAct(admin, ref, /send bank details/i);
  await expect(admin.locator("[data-admin-booking-status]")).toHaveAttribute("data-admin-booking-status", "bank_details_sent");

  await page.goto(`/mentorship/pay/${ref}`);
  await page.fill("#f-utr", `TEST${uniq()}`);
  await waitTurnstile(page);
  await page.locator("#pay-form [type=submit]").click();
  await page.waitForURL(`**/mentorship/done/${ref}`);
  await adminAct(admin, ref, /verify/i, "Sat 10am EST");
  await expect(admin.locator("[data-admin-booking-status]")).toHaveAttribute("data-admin-booking-status", "confirmed");
});

test("pay and done pages pass axe in both themes (UPI and bank transfer)", async ({ page }) => {
  const make = async (extra: Record<string, unknown>) => {
    const res = await page.request.post("/api/bookings", { data: { service: "one-on-one", tier: "standard", name: "[TEST] Axe Check", email: `axe${uniq()}@example.com`, timezone: "Asia/Kolkata", slot1: "Mon 7pm", notes: "[TEST] Accessibility check of the payment pages.", turnstileToken: "XXXX.DUMMY.TOKEN.XXXX", ...extra } });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { ref: string }).ref;
  };
  const upi = await make({ country: "India", phone: "+91 90000 44444" });
  const bank = await make({ country: "Canada" });
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((t) => localStorage.setItem("tbop-theme", t), theme);
    for (const path of [`/mentorship/pay/${upi}`, `/mentorship/pay/${bank}`, `/mentorship/done/${upi}`]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const axe = await new AxeBuilder({ page }).exclude(".cf-turnstile").analyze();
      const bad = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${theme} ${path}`).toEqual([]);
    }
  }
});
