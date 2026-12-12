import { expect, test } from "@playwright/test";

// Runs only against local/staging (Turnstile test keys auto-pass). Never against production.
test.skip(() => /thebasicsofprogramming\.com/.test(process.env.E2E_BASE_URL ?? ""), "not on production");

const waitTurnstile = (page: import("@playwright/test").Page) =>
  expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, { timeout: 20_000 });

test("contact form saves and shows confirmation", async ({ page }) => {
  await page.goto("/contact");
  await page.fill("#f-name", "[TEST] E2E Visitor");
  await page.fill("#f-email", "e2e@example.com");
  await page.selectOption("#f-subject", { index: 1 });
  await page.fill("#f-message", "[TEST] Automated end-to-end check of the contact form.");
  await waitTurnstile(page);
  await page.getByRole("button", { name: /send message/i }).click();
  await expect(page.locator("#contact-success")).toBeVisible();
});

test("contact form shows inline errors", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: /send message/i }).click();
  await expect(page.locator('#contact-form [data-error-for="email"]')).not.toBeEmpty();
});

test("workshop inquiry saves and confirms", async ({ page }) => {
  await page.goto("/mentorship#request");
  const form = page.locator("#request-form");
  await form.locator('[name="name"]').fill("[TEST] E2E Learner");
  await form.locator('[name="email"]').fill("e2e@example.com");
  await form.locator('[name="country"]').fill("India");
  await form.locator('[name="preferredSlots"]').fill("Any weekday in late January");
  await form.locator('[name="goal"]').fill("[TEST] 60 second-year students, intro to recursion.");
  await waitTurnstile(page);
  await form.locator("[type=submit]").click();
  await expect(page.locator("#request-success")).toBeVisible();
});

test("reviews: approve ×3 shows Reviews, hiding one removes it", async ({ page, request, browser }) => {
  test.setTimeout(180_000);
  const act = async (btn: import("@playwright/test").Locator) => { await Promise.all([page.waitForEvent("load"), btn.click()]); };
  const stats = async () => ((await (await request.get("/api/public/stats")).json()) as { approvedReviews: number }).approvedReviews;
  const month = new Date().toISOString().slice(0, 7);
  // Submit three stories through the public API (same path the form uses).
  for (let i = 0; i < 3; i++) {
    const r = await request.post("/api/testimonials", { data: { fullName: `[TEST] E2E Student ${i}`, displayPref: "full", email: `e2e${i}@example.com`, collegeOrCompany: "[TEST] Example College", taughtFrom: "2024-01", taughtTo: month, topics: ["Python"], format: "one_on_one", rating: 5, story: "[TEST] An automated story long enough to satisfy validation and check the full moderation flow end to end.", consent: true, turnstileToken: "XXXX.DUMMY.TOKEN.XXXX" } });
    expect(r.status()).toBe(201);
  }
  // Admin login through the UI.
  await page.goto("/admin/login");
  await page.fill("#f-password", process.env.E2E_ADMIN_PASSWORD ?? "local-admin-password");
  await waitTurnstile(page);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/admin");
  // §0f.8: the dashboard says clearly how many reviews are waiting.
  const badge = page.locator("[data-pending-badge]");
  await expect(badge).toContainText(/reviews? waiting for approval/);
  expect(Number(await badge.locator(".pending-n").textContent())).toBeGreaterThanOrEqual(3);
  // Hide every approved review first so the gate starts closed.
  await page.goto("/admin/reviews?status=approved");
  while ((await page.locator("[data-review-id] button", { hasText: "Hide" }).count()) > 0) {
    await act(page.locator("[data-review-id] button", { hasText: "Hide" }).first());
  }
  expect(await stats()).toBe(0);
  await page.goto("/");
  await expect(page.locator('nav[aria-label="Main"] a[href="/reviews"]')).toBeHidden();
  // Approve three pending E2E stories.
  await page.goto("/admin/reviews?status=pending");
  for (let i = 0; i < 3; i++) {
    await act(page.locator("[data-review-id]", { hasText: "[TEST] E2E Student" }).first().getByRole("button", { name: "Approve" }));
  }
  expect(await stats()).toBe(3);
  await page.goto("/reviews");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("In their own words.");
  await expect(page.locator("body")).not.toContainText("@example.com");
  // Prerendered pages reveal the link from /api/public/stats (browser-cached briefly), so check from a fresh visitor.
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const visitor = await fresh.newPage();
  await visitor.goto(new URL("/learn", page.url()).href);
  await expect(visitor.locator('nav[aria-label="Main"] a[href="/reviews"]')).toBeVisible();
  // Home shows up to 3 featured approved reviews (§0f.8).
  await visitor.goto(new URL("/?r=" + Date.now(), page.url()).href);
  const homeReviews = visitor.locator("[data-home-reviews] [data-review]");
  expect(await homeReviews.count()).toBeGreaterThanOrEqual(1);
  expect(await homeReviews.count()).toBeLessThanOrEqual(3);
  await fresh.close();
  // Hide one: back under the threshold.
  await page.goto("/admin/reviews?status=approved");
  await act(page.locator("[data-review-id] button", { hasText: "Hide" }).first());
  expect(await stats()).toBe(2);
});
