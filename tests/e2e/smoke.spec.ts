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

  test("in Auto the header icon is a sun or a moon, never a clock, and flips live (§0f.7)", async ({ page, isMobile }) => {
    test.skip(isMobile, "the header icon button is desktop-only");
    await page.clock.install({ time: new Date(2026, 11, 9, 18, 58, 0) });
    await page.goto("/");
    const btn = page.locator("[data-theme-menu-btn]");
    await expect(btn.locator('[data-ti="light"]')).toBeVisible();
    await expect(btn.locator('[data-ti="dark"]')).toBeHidden();
    await expect(btn.locator('[data-ti="auto"]')).toHaveCount(0);
    await page.clock.runFor(5 * 60 * 1000 + 1000);
    await expect(btn.locator('[data-ti="dark"]')).toBeVisible();
    await expect(btn.locator('[data-ti="light"]')).toBeHidden();
    await btn.click();
    await expect(page.getByRole("menuitemradio", { name: /Auto/ })).toHaveAttribute("aria-checked", "true");
  });

  // Desktop: the header's one icon button opens a menu (§0e.3). Phones: the labelled radiogroup inside the menu.
  const pickTheme = async (page: import("@playwright/test").Page, isMobile: boolean, name: RegExp | string) => {
    if (isMobile) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.getByRole("radiogroup", { name: "Colour theme" }).filter({ visible: true }).first().getByRole("radio", { name }).click();
    } else {
      await page.locator("[data-theme-menu-btn]").click();
      await page.getByRole("menuitemradio", { name }).click();
    }
  };

  test("a stored choice beats the clock and persists across pages", async ({ page, isMobile }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 8, 12, 0, 0));
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    if (!isMobile) {
      await page.locator("[data-theme-menu-btn]").click();
      const auto = page.getByRole("menuitemradio", { name: /Auto/ });
      await expect(auto).toHaveAttribute("aria-checked", "true");
      await expect(auto).toHaveAttribute("title", /dark from 7 pm to 9 am/);
      await page.keyboard.press("Escape");
    }
    await pickTheme(page, isMobile, "Dark theme");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.goto("/learn");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => localStorage.getItem("tbop-theme"))).toBe("dark");
    await pickTheme(page, isMobile, /Auto/);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await page.evaluate(() => localStorage.getItem("tbop-theme"))).toBeNull();
  });

  test("keyboard: the theme menu opens, arrows move, Enter picks, Esc closes", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop header control");
    await page.goto("/");
    const btn = page.locator("[data-theme-menu-btn]");
    await btn.focus();
    await page.keyboard.press("Enter");
    await expect(btn).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("menuitemradio", { checked: true })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme-pref", "light");
    await expect(btn).toBeFocused();
    await expect(btn).toHaveAttribute("aria-label", "Colour theme: Light");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await expect(btn).toHaveAttribute("aria-expanded", "false");
  });
});

test.describe("header (§0e.3)", () => {
  for (const width of [1024, 1280, 1440]) {
    test(`nothing wraps or collides at ${width}px; socials live in the footer only`, async ({ browser, isMobile }) => {
      test.skip(isMobile, "desktop widths");
      const ctx = await browser.newContext({ viewport: { width, height: 800 } });
      const page = await ctx.newPage();
      await page.goto("/");
      const boxes = await page.locator("header .container-x > *:visible, header nav li:visible, header .ml-auto > *:visible").evaluateAll((els) =>
        els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height, t: e.tagName }; }));
      for (const b of boxes) expect(b.h, "single line").toBeLessThanOrEqual(48);
      expect(await page.locator("header a[href*='youtube'], header a[href*='instagram'], header a[href*='linkedin']").count()).toBe(0);
      const row = await page.locator("header .container-x").evaluate((c) => c.scrollWidth <= c.clientWidth);
      expect(row, "no horizontal overflow").toBe(true);
      await expect(page.getByRole("button", { name: /Search/ }).filter({ visible: true })).toHaveCount(1);
      await ctx.close();
    });
  }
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

test("Bit appears only on the home hero, 404, newsletter-confirmed and booking-done pages (§0f.1)", async ({ page }) => {
  for (const path of ROUTES.filter((r) => r !== "/")) {
    await page.goto(path);
    expect(await page.locator("[data-bit]:has(.bit-body)").count(), path).toBe(0);
  }
  await page.goto("/");
  expect(await page.locator("[data-bit]:has(.bit-body)").count()).toBeGreaterThan(0);
  await page.goto("/no-such-page-r5");
  expect(await page.locator("[data-bit]:has(.bit-body)").count()).toBe(1);
});
