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
  test("flagship diagram renders; the hero steps only when asked (no auto-advance)", async ({ page }) => {
    await page.goto(FLAGSHIP);
    await expect(page.locator("[data-step-diagram]").first()).toBeVisible();
    await page.goto("/");
    await page.locator("[data-peel-trigger]").click();
    const count = page.locator("[data-peel-count]");
    await expect(count).toHaveText("Layer 1 of 7");
    await expect(page.locator("[data-peel-pause]")).toBeHidden();
    await page.waitForTimeout(2600);
    await expect(count).toHaveText("Layer 1 of 7");
    await page.locator("[data-peel-next]").click();
    await expect(count).toHaveText("Layer 2 of 7");
  });
});

test.describe("home hero layer peel (§0e.1)", () => {
  test("a click plays the layers in order, ~1.8 s each, and stops on the 0s and 1s with the explainer CTA", async ({ page, isMobile }) => {
    await page.goto("/");
    const count = page.locator("[data-peel-count]");
    const active = page.locator(".layer.is-active");
    await page.locator("[data-peel-trigger]").click();
    await expect(count).toHaveText("Layer 1 of 7");
    await expect(active).toHaveAttribute("data-k", "ui");
    await expect(page.locator("[data-peel-status]")).toContainText("Layer 1 of 7: What you see");
    await page.waitForTimeout(1000);
    await expect(count).toHaveText("Layer 1 of 7"); // not rushed: still on layer 1 after a second
    await expect(count).toHaveText("Layer 2 of 7", { timeout: 2500 });
    await expect(active).toHaveAttribute("data-k", "js");
    await expect(count).toHaveText("Layer 3 of 7", { timeout: 2500 });
    await expect(count).toHaveText("Layer 7 of 7", { timeout: 12000 });
    await expect(page.locator("[data-peel-end]")).toBeVisible();
    await expect(page.getByRole("link", { name: /Start with the full explainer/ })).toHaveAttribute("href", FLAGSHIP);
    if (!isMobile) await expect(page.locator('.layer[data-k="bits"]')).toBeInViewport();
  });

  test("pause holds the layer; previous/next and clicking a layer jump", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-peel-trigger]").click();
    const count = page.locator("[data-peel-count]");
    await page.getByRole("button", { name: "Pause" }).click();
    const held = await count.textContent();
    await page.waitForTimeout(2600);
    await expect(count).toHaveText(held ?? "");
    const n = Number(held?.match(/Layer (\d)/)?.[1]);
    await page.getByRole("button", { name: "Next layer" }).click();
    await expect(count).toHaveText(`Layer ${n + 1} of 7`);
    await page.locator('.layer[data-k="db"] [data-jump]').click();
    await expect(count).toHaveText("Layer 5 of 7");
    await page.getByRole("button", { name: "Previous layer" }).click();
    await expect(count).toHaveText("Layer 4 of 7");
  });

  test("keyboard only: Tab to the button, Enter plays, Space pauses", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard path is desktop");
    await page.goto("/");
    const btn = page.locator("[data-peel-trigger]");
    for (let i = 0; i < 40 && !(await btn.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(btn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-peel-count]")).toHaveText("Layer 1 of 7");
    await expect(page.getByRole("button", { name: "Pause" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.locator("[data-peel-pause]")).toHaveAttribute("aria-label", "Play");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("[data-peel-count]")).toHaveText("Layer 2 of 7");
  });

  test("no layout shift while the layers play (CLS 0, panel size fixed)", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value; }).observe({ type: "layout-shift", buffered: false });
    });
    const panel = page.locator("[data-peel]");
    const before = await panel.boundingBox();
    await page.locator("[data-peel-trigger]").click();
    for (let i = 0; i < 4; i++) {
      await page.waitForTimeout(1900);
      const b = await panel.boundingBox();
      expect(Math.abs((b?.height ?? 0) - (before?.height ?? 0))).toBeLessThan(1);
    }
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.01);
  });
});

test.describe("hero fills large screens: no blank band > 120px", () => {
  for (const [width, height] of [[1280, 800], [1440, 900], [1920, 1080], [2560, 1440]] as const) {
    test(`${width}×${height}`, async ({ browser, isMobile }) => {
      test.skip(isMobile, "desktop sizes");
      const ctx = await browser.newContext({ viewport: { width, height } });
      const page = await ctx.newPage();
      await page.goto("/");
      await page.waitForTimeout(400);
      for (const y of [0, Math.round(height / 2)]) {
        await page.evaluate((v) => window.scrollTo(0, v), y);
        await page.waitForTimeout(300);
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

test.describe("See it diagrams (§0e.2)", () => {
  const SLUGS = [
    "what-is-programming",
    "how-0s-and-1s-become-everything",
    "how-the-internet-delivers-a-message",
    "what-is-a-database",
    "what-happens-when-you-click-a-button",
  ];
  for (const slug of SLUGS) {
    test(`${slug}: every step keeps the layout still and text readable`, async ({ page }) => {
      await page.goto(`/learn/explainers/${slug}`);
      const d = page.locator("[data-step-diagram]").first();
      await d.scrollIntoViewIfNeeded();
      const stage = d.locator(".sd-stage");
      const panel = d.locator("[data-step-list]");
      const n = await d.locator("[data-goto]").count();
      expect(n).toBeGreaterThan(2);
      let first: { s: number; p: number } | null = null;
      for (let i = 0; i < n; i++) {
        await d.locator(`[data-goto="${i}"]`).click();
        await expect(d.locator("[data-step-label]")).toHaveText(`Step ${i + 1} of ${n}`);
        const s = (await stage.boundingBox())!.height;
        const p = (await panel.boundingBox())!.height;
        if (!first) first = { s, p };
        expect(Math.abs(s - first.s), `stage height at step ${i + 1}`).toBeLessThanOrEqual(1);
        expect(Math.abs(p - first.p), `panel height at step ${i + 1}`).toBeLessThanOrEqual(1);
        const min = await d.locator(".sd-svg svg").evaluate((svg) => {
          let m = Infinity;
          svg.querySelectorAll("text").forEach((t) => {
            const r = t.getBoundingClientRect();
            if (r.width === 0 || getComputedStyle(t).visibility === "hidden") return;
            const g = t.closest("[style*='visibility']") as HTMLElement | null;
            if (g && getComputedStyle(g).visibility === "hidden") return;
            const fs = parseFloat(getComputedStyle(t).fontSize);
            const scale = svg.getBoundingClientRect().width / (svg as SVGSVGElement).viewBox.baseVal.width;
            m = Math.min(m, fs * scale);
          });
          return m;
        });
        expect(min, `smallest SVG text at step ${i + 1}`).toBeGreaterThanOrEqual(13);
      }
    });
  }

  test("Expand opens the diagram full screen on the same step; Escape returns focus", async ({ page }) => {
    await page.goto("/learn/explainers/what-is-a-database");
    const d = page.locator("[data-step-diagram]").first();
    await d.scrollIntoViewIfNeeded();
    await d.locator("[data-next]").click();
    await d.locator("[data-next]").click();
    const expand = d.locator("[data-expand]");
    await expand.click();
    const dialog = page.locator("dialog.sd-dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("[data-step-label]")).toHaveText("Step 3 of 7");
    await page.keyboard.press("ArrowRight");
    await expect(dialog.locator("[data-step-label]")).toHaveText("Step 4 of 7");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(expand).toBeFocused();
    await expect(d.locator("[data-step-label]")).toHaveText("Step 4 of 7");
  });
});
