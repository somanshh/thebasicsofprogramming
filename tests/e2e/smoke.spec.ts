import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const ROUTES = ["/", "/learn", "/learn/explainers/what-is-programming", "/learn/explainers/what-happens-when-you-click-a-button", "/learn/explainers/how-0s-and-1s-become-everything", "/learn/explainers/how-the-internet-delivers-a-message", "/learn/explainers/what-is-a-database", "/learn/roadmap", "/mentorship", "/mentorship/book/free-demo", "/mentorship/book/one-on-one", "/about", "/contact", "/privacy", "/terms", "/refund-policy", "/share-your-story", "/reviews", "/admin/login"];

for (const path of ROUTES) {
  test(`${path} renders without console errors and passes axe in both themes`, async ({ page }) => {
    const errors: string[] = [];
    // Ignore messages emitted by Cloudflare's Turnstile script/iframe (third-party, outside our control).
    page.on("console", (m) => { if (m.type() === "error" && !/challenges\.cloudflare\.com/.test(m.location().url)) errors.push(`${m.text()} @ ${m.location().url}`); });
    page.on("pageerror", (e) => errors.push(e.message));
    for (const theme of ["light", "dark"] as const) {
      await page.addInitScript((t) => localStorage.setItem("tbop-theme", t), theme);
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.locator("h1").first()).toBeVisible();
      const axe = await new AxeBuilder({ page }).exclude(".cf-turnstile").analyze();
      const bad = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${theme}`).toEqual([]);
    }
    // Turnstile's own iframe may log third-party noise; ignore only that origin.
    expect(errors.filter((e) => !/challenges\.cloudflare\.com|turnstile/i.test(e))).toEqual([]);
  });
}

test.describe("theme follows the clock (§0d.1)", () => {
  test("Auto is the default: dark at 20:00, light at 10:00, and switches live at 19:00", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 11, 8, 20, 0, 0) });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme-pref", "auto");
    await page.clock.setSystemTime(new Date(2026, 11, 9, 10, 0, 0));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    // Left open: 18:58 → 19:03 flips without a reload (5-minute re-check).
    await page.clock.setSystemTime(new Date(2026, 11, 9, 18, 58, 0));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.clock.runFor(5 * 60 * 1000 + 1000);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("a stored choice beats the clock and persists across pages", async ({ page, isMobile }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 8, 12, 0, 0));
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    if (isMobile) await page.getByRole("button", { name: "Open menu" }).click();
    const group = page.getByRole("radiogroup", { name: "Colour theme" }).filter({ visible: true }).first();
    await expect(group.getByRole("radio", { name: /Auto/ })).toHaveAttribute("aria-checked", "true");
    await expect(group.getByRole("radio", { name: /Auto/ })).toHaveAttribute("title", /dark from 7 pm to 9 am/);
    await group.getByRole("radio", { name: "Dark theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(group.getByRole("radio", { name: "Dark theme" })).toHaveAttribute("aria-checked", "true");
    await page.goto("/learn");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => localStorage.getItem("tbop-theme"))).toBe("dark");
    // Back to Auto clears the stored choice.
    if (isMobile) await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("radiogroup", { name: "Colour theme" }).filter({ visible: true }).first().getByRole("radio", { name: /Auto/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await page.evaluate(() => localStorage.getItem("tbop-theme"))).toBeNull();
  });

  test("keyboard: arrow keys move through Auto · Light · Dark", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop header control");
    await page.goto("/");
    const group = page.getByRole("radiogroup", { name: "Colour theme" }).filter({ visible: true }).first();
    await group.getByRole("radio", { checked: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("html")).toHaveAttribute("data-theme-pref", "light");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("html")).toHaveAttribute("data-theme-pref", "dark");
    await expect(group.getByRole("radio", { name: "Dark theme" })).toBeFocused();
  });
});

test("social links point at the real profiles", async ({ page }) => {
  await page.goto("/");
  const hrefs = await page.locator("footer a[href^='https://']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  expect(hrefs).toEqual(expect.arrayContaining(["https://www.youtube.com/@thebasicsofprogramming", "https://www.instagram.com/thebasicsofprogramming", "https://www.linkedin.com/in/somanshh"]));
  const all = await page.locator("a[href*='github.com']").count();
  expect(all, "no GitHub links anywhere (§0d.4)").toBe(0);
});

test("404, founder redirect and admin protection", async ({ page, request }) => {
  const nf = await page.goto("/definitely-not-a-page");
  expect(nf?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This layer is missing.");
  const s = await request.get("/somansh", { maxRedirects: 0 });
  expect(s.status()).toBe(301);
  expect(s.headers()["location"]).toBe("https://somansh.pages.dev/");
  const a = await request.get("/admin", { maxRedirects: 0 });
  expect(a.status()).toBe(302);
  const api = await request.post("/api/admin/testimonials/1/approve", { headers: { origin: new URL(page.url()).origin } });
  expect(api.status()).toBe(401);
});

test("security headers are present", async ({ request }) => {
  const r = await request.get("/");
  const h = r.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBeTruthy();
});

test.describe("polish (§0d.6, §0d.14)", () => {
  test("founder avatars load (not blank) on home and about", async ({ page }) => {
    for (const path of ["/", "/about"]) {
      await page.goto(path);
      const imgs = page.locator("main picture img");
      const n = await imgs.count();
      expect(n).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        const img = imgs.nth(i);
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
        expect(await img.evaluate((el) => getComputedStyle(el).objectFit)).toBe("cover");
      }
    }
  });

  test("the 'by Somansh' badge never covers the footer, and phones use the menu link instead", async ({ page, isMobile }) => {
    await page.goto("/about");
    const badge = page.locator("[data-by-badge]");
    if (isMobile) {
      await expect(badge).toBeHidden();
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.locator("[data-menu-founder]")).toHaveAttribute("href", "/somansh");
      return;
    }
    await expect(badge).toBeVisible();
    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(badge).toBeHidden();
  });

  test("forms still look complete when Turnstile can't load", async ({ page }) => {
    await page.route("https://challenges.cloudflare.com/**", (r) => r.abort());
    await page.goto("/contact");
    await expect(page.locator("#contact-form [data-ts-failed]")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#contact-form [data-ts-failed]")).toContainText("didn't load");
  });
});

test("no horizontal overflow on phones", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only");
  for (const path of ["/", "/about", "/learn", "/mentorship", "/contact"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  }
});
