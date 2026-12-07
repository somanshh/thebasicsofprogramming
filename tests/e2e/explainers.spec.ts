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

test.describe("home hero layer peel (§0d.3)", () => {
  const lastLabel = (page: import("@playwright/test").Page) => page.locator(".peel-row").last().locator(".peel-text");

  test("a click plays the whole peel down to the 0s and 1s without scrolling; a second click reassembles", async ({ page, isMobile }) => {
    await page.goto("/");
    const btn = page.getByRole("button", { name: "Click me: peel back the layers" });
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await expect(lastLabel(page)).toHaveCSS("opacity", "0");
    const y = await page.evaluate(() => scrollY);
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-peel-status]")).toHaveText("Layer 7 of 7: 0s and 1s", { timeout: 8000 });
    await expect(lastLabel(page)).toHaveCSS("opacity", "1");
    if (!isMobile) {
      // Desktop: the whole stack, down to the 0s and 1s, is on screen with no scrolling.
      await expect(lastLabel(page)).toBeInViewport();
      expect(await page.evaluate(() => scrollY)).toBe(y);
    }
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await expect(lastLabel(page)).toHaveCSS("opacity", "0", { timeout: 8000 });
  });

  test("keyboard only: Tab to the button, Enter peels, Space reassembles", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard path is desktop");
    await page.goto("/");
    const btn = page.locator("[data-peel-trigger]");
    for (let i = 0; i < 40 && !(await btn.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(btn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-peel-status]")).toHaveText("Layer 7 of 7: 0s and 1s", { timeout: 8000 });
    await page.keyboard.press("Space");
    await expect(btn).toHaveAttribute("aria-pressed", "false");
  });

  test("the step control peels one layer at a time", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-peel-next]").click();
    await expect(page.locator("[data-peel-status]")).toHaveText("Layer 1 of 7: what you see", { timeout: 5000 });
    await page.locator("[data-peel-next]").click();
    await expect(page.locator("[data-peel-status]")).toHaveText("Layer 2 of 7: JavaScript", { timeout: 5000 });
  });
});

test.describe("hero fills large screens: pin ≤ 1 viewport, no blank band > 120px", () => {
  for (const [width, height] of [[1280, 800], [1440, 900], [1920, 1080], [2560, 1440]] as const) {
    test(`${width}×${height}`, async ({ browser, isMobile }) => {
      test.skip(isMobile, "desktop sizes");
      const ctx = await browser.newContext({ viewport: { width, height } });
      const page = await ctx.newPage();
      await page.goto("/");
      await page.waitForFunction(() => document.querySelector(".pin-spacer") !== null);
      const pinExtra = await page.evaluate(() => {
        const sp = document.querySelector<HTMLElement>(".pin-spacer")!;
        return sp.offsetHeight - sp.firstElementChild!.getBoundingClientRect().height;
      });
      expect(pinExtra, "pin length").toBeLessThanOrEqual(height);
      const docH = await page.evaluate(() => document.documentElement.scrollHeight);
      // Scan from the top through the pin and until the hero has scrolled away.
      const heroEnd = await page.evaluate(() => { const sp = document.querySelector<HTMLElement>(".pin-spacer")!; return sp.getBoundingClientRect().bottom + scrollY; });
      for (let y = 0; y <= Math.min(docH - height, heroEnd); y += Math.round(height / 4)) {
        await page.evaluate((v) => window.scrollTo(0, v), y);
        await page.waitForTimeout(450);
        const gap = await page.evaluate(() => {
          const vh = innerHeight;
          const els = document.querySelectorAll("h1,h2,h3,p,a,button,img,svg,li,label,input,.peel,.card,.step-card,header");
          const spans: [number, number][] = [];
          els.forEach((el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            if (r.height < 1 || r.width < 1 || cs.visibility === "hidden" || Number(cs.opacity) === 0) return;
            if (r.bottom <= 0 || r.top >= vh) return;
            spans.push([Math.max(0, r.top), Math.min(vh, r.bottom)]);
          });
          // Section hairline dividers are deliberate structure, not blank space.
          document.querySelectorAll("section").forEach((sec) => {
            const r = sec.getBoundingClientRect();
            const cs = getComputedStyle(sec);
            if (parseFloat(cs.borderTopWidth) > 0 && r.top > 0 && r.top < vh) spans.push([r.top, r.top + 1]);
            if (parseFloat(cs.borderBottomWidth) > 0 && r.bottom > 0 && r.bottom < vh) spans.push([r.bottom - 1, r.bottom]);
          });
          spans.sort((a, b) => a[0] - b[0]);
          let reach = 0, worst = 0;
          for (const [t, b] of spans) { if (t > reach) worst = Math.max(worst, t - reach); reach = Math.max(reach, b); }
          return Math.max(worst, vh - reach);
        });
        expect(gap, `largest blank band at scrollY=${y}`).toBeLessThanOrEqual(120);
      }
      await ctx.close();
    });
  }
});

test("analogies (§0d.9): no chai or tea stall anywhere; the flagship carries the food-app analogy through its steps", async ({ page }) => {
  for (const path of ["/", "/about", "/learn", "/mentorship", FLAGSHIP, "/learn/explainers/what-is-programming"]) {
    await page.goto(path);
    const text = (await page.locator("body").textContent()) ?? "";
    expect(text, path).not.toMatch(/\bchai\b|tea stall/i);
  }
  await page.goto(FLAGSHIP);
  await expect(page.getByRole("heading", { name: /Ordering food in a delivery app/ })).toBeVisible();
  const steps = await page.locator("body").textContent();
  expect((steps!.match(/In the food app:/g) ?? []).length).toBeGreaterThanOrEqual(7);
});
