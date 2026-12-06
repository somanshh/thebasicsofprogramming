import { expect, test } from "@playwright/test";

const FLAGSHIP = "/learn/explainers/what-happens-when-you-click-a-button";

test("step diagram advances with Next and announces the step", async ({ page }) => {
  await page.goto("/learn/explainers/what-is-programming");
  const diagram = page.locator("[data-step-diagram]").first();
  await diagram.scrollIntoViewIfNeeded();
  const live = diagram.locator("[data-live]");
  const next = diagram.locator("[data-next]");
  if (await next.isVisible()) {
    const before = await live.textContent();
    await next.click();
    await expect(live).not.toHaveText(before ?? "");
  }
});

test("depth switcher swaps the explanation and remembers the choice", async ({ page }) => {
  await page.goto("/learn/explainers/what-is-programming");
  const control = page.locator("[data-depth-control]").first();
  await control.locator('[data-level="deeper"]').click();
  await expect(control.locator('[data-level="deeper"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('[data-level-panel="deeper"]').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-depth-control] [data-level="deeper"]').first()).toHaveAttribute("aria-checked", "true");
});

test("quick check explains right and wrong answers", async ({ page }) => {
  await page.goto("/learn/explainers/what-is-programming");
  const q = page.locator("[data-quick-check] fieldset").first();
  const answer = Number(await q.getAttribute("data-answer"));
  const wrong = answer === 0 ? 1 : 0;
  await q.locator("label.qc-opt").nth(wrong).click();
  await expect(q.locator(".qc-feedback")).toBeVisible();
  await expect(q.locator(".qc-feedback")).toHaveClass(/is-wrong/);
  await q.locator("label.qc-opt").nth(answer).click();
  await expect(q.locator(".qc-feedback")).toHaveClass(/is-right/);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("flagship shows the full diagram statically and the hero stack is open", async ({ page }) => {
    await page.goto(FLAGSHIP);
    await expect(page.locator("[data-step-diagram]").first()).toBeVisible();
    await page.goto("/");
    await expect(page.locator(".peel-text").last()).toBeVisible();
  });
});

test("layer peel opens on tap", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-peel-trigger]").click();
  await expect(page.locator("[data-peel-status]")).toContainText("Layer");
});
