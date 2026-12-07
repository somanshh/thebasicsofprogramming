// Booking-flow evidence on STAGING (fake bank secrets, Turnstile test keys):
// E2E_ADMIN_PASSWORD=… node scripts/booking-shots.mjs <stagingBase> <outDir>
import { chromium, request } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const api = await request.newContext({ baseURL: base });
const u = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const T = "XXXX.DUMMY.TOKEN.XXXX";
const mk = async (extra) => {
  const r = await api.post("/api/bookings", { data: { service: "one-on-one", tier: "standard", name: "[TEST] Evidence Student", email: `evidence${u()}@example.com`, timezone: "Asia/Kolkata", slot1: "Mon 7pm IST", notes: "[TEST] Evidence screenshot booking.", turnstileToken: T, ...extra } });
  if (r.status() !== 201) throw new Error(`create ${r.status()} ${await r.text()}`);
  return (await r.json()).ref;
};
const upi = await mk({ country: "India", phone: `+91 9${u().slice(-9)}` });
const bank = await mk({ country: "Canada" });
const demoEmail = `evidence-demo${u()}@example.com`;
const demo = await mk({ service: "free-demo", tier: undefined, email: demoEmail, country: "India", phone: `+91 9${u().slice(-9)}` });
const submitted = await mk({ country: "India", phone: `+91 9${u().slice(-9)}` });
const utr = String(Date.now()).slice(-9) + String(100 + Math.floor(Math.random() * 900));
const pr = await api.post("/api/payments/utr", { data: { ref: submitted, utr, turnstileToken: T } });
if (pr.status() !== 200) throw new Error(`utr ${pr.status()}`);

const browser = await chromium.launch();
const sizes = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const pub = [["pay-upi", `/mentorship/pay/${upi}`], ["pay-bank-waiting", `/mentorship/pay/${bank}`], ["done-demo", `/mentorship/done/${demo}`], ["done-payment-submitted", `/mentorship/done/${submitted}`]];
for (const [dev, viewport] of Object.entries(sizes)) {
  for (const theme of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: dev === "mobile" ? 2 : 1, isMobile: dev === "mobile", hasTouch: dev === "mobile" });
    await ctx.addInitScript((t) => { try { localStorage.setItem("tbop-theme", t); } catch {} }, theme);
    const page = await ctx.newPage();
    for (const [name, p] of pub) {
      await page.goto(base + p, { waitUntil: "load" });
      await page.waitForFunction(() => !document.querySelector(".cf-turnstile") || document.querySelector('input[name="cf-turnstile-response"]')?.value, null, { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(1200);
      await page.screenshot({ path: join(out, `after-booking-${name}-${dev}-${theme}.png`), fullPage: true });
    }
    // Repeat demo → friendly refusal.
    await page.goto(base + "/mentorship/book/free-demo", { waitUntil: "load" });
    await page.fill("#f-name", "[TEST] Evidence Student");
    await page.fill("#f-email", demoEmail);
    await page.fill("#f-phone", `+91 9${u().slice(-9)}`);
    await page.fill("#f-slot1", "Tue 6pm IST");
    await page.fill("#f-notes", "[TEST] Second demo attempt for evidence.");
    await page.locator('#booking-form input[name="cf-turnstile-response"]').waitFor({ state: "attached", timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('#booking-form input[name="cf-turnstile-response"]')?.value, null, { timeout: 20000 });
    await page.locator("#booking-form [type=submit]").click();
    await page.locator("[data-demo-used]").waitFor({ state: "visible", timeout: 15000 });
    await page.locator("[data-demo-used]").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(out, `after-booking-demo-refused-${dev}-${theme}.png`) });
    // Admin (bank panel shows only the last 4 of the FAKE staging number).
    await page.goto(base + "/admin/login", { waitUntil: "load" });
    await page.fill("#f-password", process.env.E2E_ADMIN_PASSWORD ?? "");
    await page.waitForFunction(() => document.querySelector('input[name="cf-turnstile-response"]')?.value, null, { timeout: 20000 });
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/admin");
    await page.screenshot({ path: join(out, `after-admin-dashboard-${dev}-${theme}.png`), fullPage: true });
    for (const [name, p] of [["admin-bookings", "/admin/bookings"], ["admin-booking-bank", `/admin/bookings/${bank}`], ["admin-booking-utr", `/admin/bookings/${submitted}`], ["admin-booking-demo", `/admin/bookings/${demo}`]]) {
      await page.goto(base + p, { waitUntil: "load" });
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(out, `after-${name}-${dev}-${theme}.png`), fullPage: true });
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`booking shots → ${out} (refs ${upi} ${bank} ${demo} ${submitted})`);
