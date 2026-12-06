import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const ROUTES = ["/", "/learn", "/learn/explainers/what-is-programming", "/learn/explainers/what-happens-when-you-click-a-button", "/mentorship", "/about", "/contact", "/privacy", "/terms", "/refund-policy", "/share-your-story", "/reviews", "/admin/login"];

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

test("theme choice persists across pages", async ({ page }) => {
  await page.goto("/");
  const start = await page.locator("html").getAttribute("data-theme");
  await page.locator("[data-theme-toggle]:visible").first().click();
  const flipped = start === "dark" ? "light" : "dark";
  await expect(page.locator("html")).toHaveAttribute("data-theme", flipped);
  await page.goto("/learn");
  await expect(page.locator("html")).toHaveAttribute("data-theme", flipped);
});

test("social links point at the real profiles", async ({ page }) => {
  await page.goto("/");
  const hrefs = await page.locator("footer a[href^='https://']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  expect(hrefs).toEqual(expect.arrayContaining(["https://www.youtube.com/@thebasicsofprogramming", "https://www.instagram.com/thebasicsofprogramming", "https://www.linkedin.com/in/somanshh", "https://github.com/somanshh"]));
});

test("404, founder redirect and admin protection", async ({ page, request }) => {
  const nf = await page.goto("/definitely-not-a-page");
  expect(nf?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This layer is missing.");
  const s = await request.get("/somansh", { maxRedirects: 0 });
  expect(s.status()).toBe(302);
  expect(s.headers()["location"]).toMatch(/\/about#founder$/);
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
