import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Release 3: roadmap, RSS, ⌘K search, "Was this clear?", newsletter double opt-in.
const external = process.env.E2E_BASE_URL ?? "";
const onProduction = /thebasicsofprogramming\.com/.test(external);

const R3_EXPLAINERS = ["how-0s-and-1s-become-everything", "how-the-internet-delivers-a-message", "what-is-a-database"];

/** Reads one value from the staging D1 (local when running against wrangler dev, remote for the staging URL). */
function d1Value(sql: string): string | undefined {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "tbop-db-staging", "--env", "staging", external ? "--remote" : "--local", "--json", "--command", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const rows = (JSON.parse(out) as { results: Record<string, string>[] }[])[0]?.results ?? [];
  return rows[0] ? Object.values(rows[0])[0] : undefined;
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).exclude(".cf-turnstile").analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test.describe("roadmap", () => {
  test("links every explainer, shows dimmed coming-soon topics, and moves with the arrow keys", async ({ page, isMobile }) => {
    await page.goto("/learn/roadmap");
    const svg = page.locator("[data-roadmap]");
    for (const slug of ["what-is-programming", ...R3_EXPLAINERS, "what-happens-when-you-click-a-button"]) {
      await expect(svg.locator(`a[data-node="${slug}"]`)).toHaveAttribute("href", `/learn/explainers/${slug}`);
    }
    const soon = svg.locator(".rm-node.is-soon");
    expect(await soon.count()).toBeGreaterThan(0);
    expect(await soon.count()).toBeLessThanOrEqual(6);
    expect(await svg.locator(".rm-edge").count()).toBeGreaterThan(3);
    if (!isMobile) {
      await svg.locator('[data-node="what-is-programming"]').focus();
      await page.keyboard.press("ArrowRight");
      const id = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.node);
      expect(R3_EXPLAINERS).toContain(id);
      await expect(svg.locator(".rm-edge.is-lit").first()).toBeVisible();
    }
    expect(await axe(page)).toEqual([]); // both themes: smoke.spec.ts
  });
});

test("RSS feed lists every published explainer with absolute links", async ({ request, baseURL }) => {
  const res = await request.get("/rss.xml");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("xml");
  const xml = await res.text();
  expect(xml).toContain("<rss version=\"2.0\"");
  for (const slug of ["what-is-programming", ...R3_EXPLAINERS, "what-happens-when-you-click-a-button"]) expect(xml).toContain(`/learn/explainers/${slug}</link>`);
  expect(xml).toMatch(/<link>https?:\/\//);
  void baseURL;
});

test.describe("⌘K search", () => {
  test("keyboard shortcut opens it and finds an explainer", async ({ page, isMobile }) => {
    await page.goto("/learn");
    if (isMobile) await page.getByRole("button", { name: "Search", exact: true }).click();
    else await page.keyboard.press("ControlOrMeta+k");
    const input = page.getByRole("combobox", { name: /search/i });
    await expect(input).toBeFocused();
    await input.fill("librarian");
    const first = page.locator("#search-results a[role=option]").first();
    await expect(first).toHaveAttribute("href", "/learn/explainers/what-is-a-database", { timeout: 15_000 });
    await expect(first).toHaveAttribute("aria-selected", "true");
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await page.waitForURL("**/learn/explainers/what-is-a-database");
  });

  test("no results says so; Escape closes and returns focus", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop trigger");
    await page.goto("/");
    const trigger = page.locator(".search-trigger");
    await trigger.click();
    await page.getByRole("combobox", { name: /search/i }).fill("zzqxj");
    await expect(page.locator("[data-search-status]")).toContainText("No results", { timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(page.locator("#search-dialog")).not.toHaveAttribute("open");
    await expect(trigger).toBeFocused();
  });
});

test.describe("new explainers (R3)", () => {
  for (const slug of R3_EXPLAINERS) {
    test(`${slug}: step diagram, depth switch and quick check work`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`/learn/explainers/${slug}`);
      await expect(page.locator("h1")).toHaveCount(1);
      const next = page.getByRole("button", { name: /next/i }).first();
      await next.scrollIntoViewIfNeeded();
      await next.click();
      await expect(page.locator("[data-step-label], [aria-live]").first()).toBeAttached();
      await page.getByRole("radio", { name: "Engineer" }).first().click();
      await expect(page.getByRole("radio", { name: "Engineer" }).first()).toHaveAttribute("aria-checked", "true");
      await expect(page.getByText(/where the analogy breaks/i).filter({ visible: true }).first()).toBeVisible();
      expect(await page.locator("body").innerText()).not.toMatch(/\bchai\b|tea[- ]stall/i);
      expect(errors).toEqual([]);
    });
  }

  test("flipping switches changes the number, letter and colour", async ({ page }) => {
    await page.goto("/learn/explainers/how-0s-and-1s-become-everything");
    const flipper = page.locator("[data-bit-flipper]");
    await flipper.scrollIntoViewIfNeeded();
    const before = await flipper.innerText();
    await flipper.getByRole("button", { name: /Switch worth/ }).first().click();
    await expect.poll(() => flipper.innerText()).not.toBe(before);
  });
});

test.describe("writes (staging/local only)", () => {
  test.skip(() => onProduction, "never write to production");

  test("Was this clear? saves one vote per browser", async ({ page }) => {
    const slug = "what-is-a-database";
    await page.goto(`/learn/explainers/${slug}`);
    const box = page.locator(`[data-was-clear="${slug}"]`);
    await box.scrollIntoViewIfNeeded();
    const saved = page.waitForResponse((r) => r.url().endsWith("/api/feedback") && r.request().method() === "POST");
    await box.getByRole("button", { name: /yes, it clicked/i }).click();
    expect((await saved).status()).toBe(201);
    await expect(box.locator("[data-clear-thanks]")).toBeVisible();
    await page.reload();
    await expect(box.locator("[data-clear-thanks]")).toBeVisible();
    await expect(box.getByRole("button", { name: /yes, it clicked/i })).toBeHidden();
  });

  test("newsletter: subscribe → confirm with the token from the DB → unsubscribe", async ({ page }) => {
    test.setTimeout(90_000);
    const email = `e2e-news-${Date.now()}@example.com`;
    await page.goto("/learn");
    const form = page.locator("footer form[data-newsletter]");
    await form.locator('input[name="email"]').fill(email);
    await expect(form.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, { timeout: 20_000 });
    await form.locator("[type=submit]").click();
    await expect(page.locator("footer [data-newsletter-done]")).toBeVisible();
    const token = d1Value(`SELECT confirm_token FROM newsletter_subscribers WHERE email = '${email}'`);
    expect(token).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    await page.goto(`/newsletter/confirm?token=${token}`);
    await expect(page.locator("[data-newsletter-result]")).toHaveAttribute("data-newsletter-result", "confirmed");
    expect(d1Value(`SELECT status FROM newsletter_subscribers WHERE email = '${email}'`)).toBe("confirmed");
    await page.goto(`/newsletter/confirm?token=${token}`);
    await expect(page.locator("[data-newsletter-result]")).toHaveAttribute("data-newsletter-result", "already");
    await page.goto(`/newsletter/unsubscribe?token=${token}`);
    const btn = page.getByRole("button", { name: /unsubscribe/i });
    if (await btn.count()) await btn.click();
    await expect.poll(() => d1Value(`SELECT status FROM newsletter_subscribers WHERE email = '${email}'`)).toBe("unsubscribed");
  });
});
