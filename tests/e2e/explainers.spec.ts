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

  test("no layout shift while the layers play (CLS 0, panel size fixed once open)", async ({ page }) => {
    await page.goto("/");
    const panel = page.locator("[data-peel]");
    await page.locator("[data-peel-trigger]").click();
    await page.waitForTimeout(700); // the ~400 ms expand has finished
    await page.evaluate(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value; }).observe({ type: "layout-shift", buffered: false });
    });
    const before = await panel.boundingBox();
    for (let i = 0; i < 4; i++) {
      await page.waitForTimeout(1900);
      const b = await panel.boundingBox();
      expect(Math.abs((b?.height ?? 0) - (before?.height ?? 0))).toBeLessThan(1);
    }
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.01);
  });
});

test.describe("home hero: collapsed by default, Bit joins the peel (§0f.1)", () => {
  test("collapsed card holds only the invitation; Bit sits beside Click me", async ({ page }) => {
    await page.goto("/");
    const peel = page.locator("[data-peel]");
    await expect(peel.locator(".layer").first()).toBeHidden();
    await expect(peel.getByRole("heading", { name: /behind the scenes/ })).toBeVisible();
    const btn = (await page.locator("[data-peel-trigger]").boundingBox())!;
    const card = (await peel.boundingBox())!;
    expect(card.y + card.height - (btn.y + btn.height), "no dead space under the button").toBeLessThan(48);
    const bit = (await page.locator("[data-peel-mascot]").boundingBox())!;
    expect(bit.x).toBeGreaterThan(btn.x + btn.width);
    expect(Math.abs(bit.y + bit.height / 2 - (btn.y + btn.height / 2))).toBeLessThan(16);
  });

  test("click expands smoothly without moving the left column; Bit hops onto the active layer; Close collapses", async ({ page, isMobile }) => {
    await page.goto("/");
    const peel = page.locator("[data-peel]");
    const h1 = page.locator("h1");
    const pageY = () => h1.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    const top0 = await pageY();
    const hClosed = (await peel.boundingBox())!.height;
    await page.locator("[data-peel-trigger]").click();
    await page.waitForTimeout(150);
    const mid = (await peel.boundingBox())!.height;
    await page.waitForTimeout(600);
    const open = (await peel.boundingBox())!.height;
    expect(open).toBeGreaterThan(hClosed + 100);
    expect(mid, "height animates, not a jump").toBeLessThan(open - 5);
    expect(Math.abs((await pageY()) - top0), "left column stays put").toBeLessThan(1);
    await page.getByRole("button", { name: "Pause" }).click();
    if (!isMobile) {
      const row = (await page.locator(".layer.is-active").boundingBox())!;
      const bit = (await page.locator("[data-peel-mascot]").boundingBox())!;
      expect(Math.abs(bit.y + bit.height / 2 - (row.y + row.height / 2))).toBeLessThan(10);
      expect(bit.x + bit.width).toBeLessThanOrEqual(row.x + 12);
    }
    await page.locator('.layer[data-k="bits"] [data-jump]').click();
    await expect(page.locator("[data-peel-end]")).toBeVisible();
    await expect(page.getByRole("button", { name: "Replay" })).toBeVisible();
    await page.waitForTimeout(600);
    const endLine = (await page.locator(".peel-end-line").boundingBox())!;
    const bitEnd = (await page.locator("[data-peel-mascot]").boundingBox())!;
    expect(Math.abs(bitEnd.y + bitEnd.height / 2 - (endLine.y + endLine.height / 2))).toBeLessThan(14);
    await page.getByRole("button", { name: "Close" }).click();
    await page.waitForTimeout(700);
    expect(Math.abs((await peel.boundingBox())!.height - hClosed)).toBeLessThan(2);
    await expect(page.locator("[data-peel-trigger]")).toBeFocused();
    expect(Math.abs((await pageY()) - top0)).toBeLessThan(1);
  });

  test("Bit is noticeable (56–64 px desktop, 44–48 px phone) and never overlaps the button or a layer (§0g.1)", async ({ page, isMobile }) => {
    await page.goto("/");
    const bit = (await page.locator("[data-peel-mascot]").boundingBox())!;
    if (isMobile) { expect(bit.width).toBeGreaterThanOrEqual(44); expect(bit.width).toBeLessThanOrEqual(48); }
    else { expect(bit.width).toBeGreaterThanOrEqual(56); expect(bit.width).toBeLessThanOrEqual(64); }
    const btn = (await page.locator("[data-peel-trigger]").boundingBox())!;
    expect(bit.x, "no overlap with Click me").toBeGreaterThanOrEqual(btn.x + btn.width);
    if (isMobile) return;
    await page.locator("[data-peel-trigger]").click();
    await page.getByRole("button", { name: "Pause" }).click();
    for (let i = 0; i < 7; i++) {
      await page.waitForTimeout(500);
      const b = (await page.locator("[data-peel-mascot]").boundingBox())!;
      const rows = await page.locator(".layer").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().left));
      for (const l of rows) expect(b.x + b.width, "Bit stays in the gutter, left of every layer").toBeLessThanOrEqual(l + 1);
      if (i < 6) await page.getByRole("button", { name: "Next layer" }).click();
    }
  });

  test("the card expands around the middle: it grows upward too and the left column never moves (§0g.6)", async ({ page, isMobile }) => {
    test.skip(isMobile, "stacked below 1024 px: the card grows downward under the text");
    for (const [w, h] of [[1280, 800], [1440, 900], [1920, 1080]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      const peel = page.locator("[data-peel]");
      const left = page.locator("[data-hero] h1");
      const pageTop = (l: typeof peel) => l.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      const c0 = await pageTop(peel);
      const l0 = await pageTop(left);
      await expect(page.locator("[data-hero] > div")).toHaveCSS("align-items", "center");
      await page.locator("[data-peel-trigger]").click();
      await page.waitForTimeout(900);
      expect(await pageTop(peel), `${w}: the card grows upward as well as downward`).toBeLessThan(c0 - 40);
      expect(Math.abs((await pageTop(left)) - l0), `${w}: left column stays put`).toBeLessThan(1);
      const r = (await peel.boundingBox())!;
      const header = (await page.locator("header.sticky").boundingBox())!;
      expect(r.y, "top of the card stays in view below the header").toBeGreaterThanOrEqual(header.y + header.height - 1);
      const active = (await page.locator(".layer.is-active").boundingBox())!;
      expect(active.y + active.height).toBeLessThanOrEqual(h);
    }
  });

  test("at most one Bit visible on the home page at any time", async ({ page }) => {
    await page.goto("/");
    const visibleBits = () => page.locator("[data-bit]").evaluateAll((els) => els.filter((e) => {
      const r = e.getBoundingClientRect(); let n: Element | null = e;
      while (n) { const cs = getComputedStyle(n); if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false; n = n.parentElement; }
      return r.width > 0;
    }).length);
    expect(await visibleBits()).toBe(1);
    await page.locator("[data-peel-trigger]").click();
    await page.waitForTimeout(600);
    expect(await visibleBits()).toBe(1);
    await page.locator('.layer[data-k="bits"] [data-jump]').click();
    await page.waitForTimeout(400);
    expect(await visibleBits()).toBe(1);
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
        // ≥ 13 px text applies from 768 px up; phones use the fit-to-width expanded layout instead (§0f.3).
        if ((page.viewportSize()?.width ?? 1280) >= 768) expect(min, `smallest SVG text at step ${i + 1}`).toBeGreaterThanOrEqual(13);
        else {
          const sc = await d.locator("[data-sd-scroll]").evaluate((el) => [el.scrollWidth, el.clientWidth]);
          expect(sc[0], `no sideways scroll at step ${i + 1}`).toBeLessThanOrEqual(sc[1]!);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          await expect(d.locator("[data-expand]")).toBeHidden();
        }
      }
    });
  }

  test("390×844: every diagram fits the screen at every step; Expand is hidden (§0f.3)", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    for (const slug of SLUGS) {
      await page.goto(`/learn/explainers/${slug}`);
      const d = page.locator("[data-step-diagram]").first();
      await d.scrollIntoViewIfNeeded();
      await expect(d.locator("[data-expand]")).toBeHidden();
      const n = await d.locator("[data-goto]").count();
      for (let i = 0; i < n; i++) {
        await d.locator(`[data-goto="${i}"]`).click();
        const [sw, cw] = await d.locator("[data-sd-scroll]").evaluate((el) => [el.scrollWidth, el.clientWidth]);
        expect(sw, `${slug} step ${i + 1}`).toBeLessThanOrEqual(cw!);
        const box = (await d.locator(".sd-svg svg").boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(390);
      }
    }
    await ctx.close();
  });

  test("the last step offers Start over, which returns to step 1; Home/End jump (§0f.3)", async ({ page }) => {
    for (const slug of SLUGS) {
      await page.goto(`/learn/explainers/${slug}`);
      const d = page.locator("[data-step-diagram]").first();
      await d.scrollIntoViewIfNeeded();
      const n = await d.locator("[data-goto]").count();
      const next = d.locator("[data-next]");
      await expect(next).toHaveAccessibleName("Next step");
      await d.focus();
      await page.keyboard.press("End");
      await expect(d.locator("[data-step-label]")).toHaveText(`Step ${n} of ${n}`);
      await expect(next).toHaveAccessibleName("Start over from step 1");
      await expect(next).toBeEnabled();
      await next.click();
      await expect(d.locator("[data-step-label]")).toHaveText(`Step 1 of ${n}`);
      await d.locator(`[data-goto="2"]`).click();
      await d.focus();
      await page.keyboard.press("Home");
      await expect(d.locator("[data-step-label]")).toHaveText(`Step 1 of ${n}`);
    }
  });

  test("Expand opens the diagram full screen on the same step; Escape returns focus", async ({ page, isMobile }) => {
    test.skip(isMobile, "Expand is hidden on phones (§0f.3)");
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

test("You've already met it (§0f.4): one column, read in order, body-size text, in all 5 explainers", async ({ page }) => {
  for (const slug of ["what-is-programming", "how-0s-and-1s-become-everything", "how-the-internet-delivers-a-message", "what-is-a-database", "what-happens-when-you-click-a-button"]) {
    await page.goto(`/learn/explainers/${slug}`);
    const items = page.locator("[data-met-list] > li");
    const n = await items.count();
    expect(n).toBeGreaterThanOrEqual(3);
    let lastY = -1;
    const xs = new Set<number>();
    for (let i = 0; i < n; i++) {
      const b = (await items.nth(i).boundingBox())!;
      expect(b.y, `${slug} item ${i + 1} below the previous one`).toBeGreaterThan(lastY);
      lastY = b.y;
      xs.add(Math.round(b.x));
      await expect(items.nth(i).locator(".met-n")).toHaveText(String(i + 1).padStart(2, "0"));
      const fs = await items.nth(i).locator(".met-text").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(fs).toBeGreaterThanOrEqual(16);
    }
    expect(xs.size, `${slug}: single column`).toBe(1);
    // Visible text only (glossary cards are hidden until opened and carry their own "Learn more →").
    expect(await page.locator("[data-met-list]").innerText()).not.toContain("→");
  }
});

const ALL = ["what-is-programming", "how-0s-and-1s-become-everything", "how-the-internet-delivers-a-message", "what-is-a-database", "what-happens-when-you-click-a-button"];

test.describe("depth box (§0f.5)", () => {
  test("every level: an opening line, then mini-steps with a coloured dot, ≤ 2 sentences, ≤ 1 code pill, only the label bold", async ({ page }) => {
    for (const slug of ALL) {
      await page.goto(`/learn/explainers/${slug}`);
      for (const level of ["simple", "deeper", "engineer"]) {
        const panel = page.locator(`[data-level-panel="${level}"]`);
        const first = await panel.evaluate((el) => el.firstElementChild?.tagName);
        expect(first, `${slug}/${level} opens with one line`).toBe("P");
        const pts = panel.locator(".dp");
        const n = await pts.count();
        expect(n, `${slug}/${level} points`).toBeGreaterThanOrEqual(3);
        for (let i = 0; i < n; i++) {
          const body = pts.nth(i).locator(".dp-body");
          const text = (await body.evaluate((el) => { const c = el.cloneNode(true) as HTMLElement; c.querySelectorAll(".term-card").forEach((x) => x.remove()); return c.textContent ?? ""; })).replace(/\b(e\.g|i\.e|vs)\./g, "$1").replace(/\b([A-Z])\. /g, "$1 ").replace(/\d\.\d/g, "0");
          const sentences = text.split(/(?<=[.?!])\s+(?=[A-Z“(])/).filter((x) => x.trim()).length;
          expect(sentences, `${slug}/${level} point ${i + 1}: "${text}"`).toBeLessThanOrEqual(2);
          expect(await body.locator("code").count(), `${slug}/${level} point ${i + 1} code pills`).toBeLessThanOrEqual(1);
          expect(await body.locator("b, strong").count(), `${slug}/${level} point ${i + 1} bold`).toBe(0);
          await expect(pts.nth(i).locator(".dp-dot")).toHaveCount(1);
        }
        expect(await panel.locator("details.depth-more").count()).toBeLessThanOrEqual(1);
      }
    }
  });

  test("switching levels keeps the control still, animates the height, and keeps one text size", async ({ page }) => {
    await page.goto("/learn/explainers/what-happens-when-you-click-a-button");
    const ctl = page.locator("[data-depth-control]").first();
    await ctl.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const y0 = (await ctl.boundingBox())!.y;
    const card = page.locator("[data-depth-card]");
    const h0 = (await card.boundingBox())!.height;
    await ctl.locator('[data-level="engineer"]').click();
    await page.waitForTimeout(60);
    const hMid = (await card.boundingBox())!.height;
    await page.waitForTimeout(400);
    const h1 = (await card.boundingBox())!.height;
    expect(Math.abs((await ctl.boundingBox())!.y - y0)).toBeLessThan(1);
    if (Math.abs(h1 - h0) > 40) expect(Math.min(Math.abs(hMid - h0), Math.abs(hMid - h1)), "mid-animation height").toBeGreaterThan(2);
    const sizes = new Set<string>();
    for (const level of ["simple", "deeper", "engineer"]) {
      await ctl.locator(`[data-level="${level}"]`).click();
      sizes.add(await page.locator(`[data-level-panel="${level}"] .dp-body`).first().evaluate((el) => getComputedStyle(el).fontSize));
    }
    expect(sizes.size).toBe(1);
  });
});

test.describe("glossary tooltips (§0f.6)", () => {
  const ENG = "/learn/explainers/what-happens-when-you-click-a-button";
  const openEngineer = async (page: import("@playwright/test").Page) => {
    await page.addInitScript(() => localStorage.setItem("tbop-depth", "engineer"));
    await page.goto(ENG);
    const t = page.locator('[data-level-panel="engineer"] [data-term-btn]').first();
    await t.scrollIntoViewIfNeeded();
    return t;
  };

  test("opens on hover and on keyboard focus; Esc closes; no layout shift; zero axe violations", async ({ page, isMobile }) => {
    test.skip(isMobile, "hover and keyboard are desktop");
    const t = await openEngineer(page);
    const card = page.locator("#" + (await t.getAttribute("aria-controls")));
    await expect(card).toBeHidden();
    await expect(t).toHaveAttribute("aria-describedby", /.+/);
    const before = await page.locator("[data-depth-card]").boundingBox();
    await t.hover();
    await expect(card).toBeVisible();
    await expect(t).toHaveAttribute("aria-expanded", "true");
    expect(await page.locator("[data-depth-card]").boundingBox()).toEqual(before);
    // The card never covers the line being read.
    const tb = (await t.boundingBox())!;
    const cb = (await card.boundingBox())!;
    expect(cb.y >= tb.y + tb.height || cb.y + cb.height <= tb.y).toBe(true);
    const { default: AxeBuilder } = await import("@axe-core/playwright");
    const res = await new AxeBuilder({ page }).include("[data-depth-root]").analyze();
    expect(res.violations.map((v) => v.id)).toEqual([]);
    await page.mouse.move(5, 5);
    await expect(card).toBeHidden();
    await t.focus();
    await expect(card).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await expect(t).toBeFocused();
  });

  test("opens on tap; tapping outside closes it", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch");
    const t = await openEngineer(page);
    const card = page.locator("#" + (await t.getAttribute("aria-controls")));
    await t.tap();
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.locator("h1").tap();
    await expect(card).toBeHidden();
  });

  test("usage rule (§0g.2): first use per region, ≤ 3 per paragraph, never in headings, links or buttons", async ({ page }) => {
    for (const slug of ALL) {
      for (const level of ["simple", "deeper", "engineer"]) {
        await page.addInitScript((l) => localStorage.setItem("tbop-depth", l), level);
        await page.goto(`/learn/explainers/${slug}`);
        const info = await page.locator("[data-term]").evaluateAll((els) => els
          .filter((e) => { const p = e.closest("[data-level-panel]") as HTMLElement | null; return !p || !p.hidden; })
          .map((e) => ({
            t: (e as HTMLElement).dataset.term!,
            region: e.closest("[data-level-panel]") ? "depth" : e.closest("[data-step-diagram]") ? "diagram" : "prose",
            block: (() => { const b = e.closest("p,li,td,.dp"); return b ? Array.from(document.querySelectorAll("p,li,td,.dp")).indexOf(b) : -1; })(),
            bad: !!e.parentElement!.closest("h1,h2,h3,h4,a,button,summary,.dp-label"),
          })));
        expect(info.length, `${slug}/${level}: some words explained`).toBeGreaterThanOrEqual(2);
        for (const region of ["prose", "diagram", "depth"]) {
          const ts = info.filter((i) => i.region === region).map((i) => i.t);
          expect(new Set(ts).size, `${slug}/${level}/${region} duplicates: ${ts.join(",")}`).toBe(ts.length);
        }
        const perBlock = new Map<number, number>();
        for (const i of info) perBlock.set(i.block, (perBlock.get(i.block) ?? 0) + 1);
        expect(Math.max(...perBlock.values()), `${slug}/${level} density`).toBeLessThanOrEqual(3);
        expect(info.filter((i) => i.bad), `${slug}/${level} placement`).toEqual([]);
      }
    }
  });

  test("the dotted underline is clearly visible: ~1.5 px, accent, offset, help cursor (§0g.2)", async ({ page }) => {
    for (const theme of ["light", "dark"]) {
      await page.addInitScript((t) => localStorage.setItem("tbop-theme", t), theme);
      await page.goto("/learn/explainers/how-the-internet-delivers-a-message");
      const st = await page.locator("[data-term-btn]").first().evaluate((b) => { const c = getComputedStyle(b); return { style: c.textDecorationStyle, w: c.textDecorationThickness, off: c.textUnderlineOffset, cursor: c.cursor, color: c.textDecorationColor }; });
      expect(st.style).toBe("dotted");
      expect(parseFloat(st.w)).toBeGreaterThanOrEqual(1.5);
      expect(parseFloat(st.off)).toBeGreaterThan(2);
      expect(st.cursor).toBe("help");
      expect(st.color).not.toMatch(/rgba?\(0, 0, 0/);
    }
  });

  test("first-time hint above the first dotted word; gone after the first open and remembered (§0g.2)", async ({ page, isMobile }) => {
    await page.goto("/learn/explainers/how-the-internet-delivers-a-message");
    const first = page.locator("[data-term]:visible").first();
    await first.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 1);
    const hint = page.locator("[data-term-hint]");
    await expect(hint).toHaveCount(1);
    await expect(hint).toContainText("Dotted words have a quick explanation");
    const hb = (await hint.boundingBox())!;
    const tb = (await first.locator("[data-term-btn]").boundingBox())!;
    expect(hb.y + hb.height, "hint sits above the word").toBeLessThanOrEqual(tb.y);
    expect(hb.x).toBeGreaterThanOrEqual(0);
    expect(hb.x + hb.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    const btn = first.locator("[data-term-btn]");
    if (isMobile) await btn.tap(); else await btn.focus();
    await expect(page.locator("#" + (await btn.getAttribute("aria-controls")))).toBeVisible();
    await expect(hint).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("tbop-term-hint"))).toBe("seen");
    await page.goto("/learn/explainers/what-is-a-database");
    await page.locator("[data-term]:visible").first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await expect(page.locator("[data-term-hint]")).toHaveCount(0);
  });

  test("tooltips also work inside diagram steps and on the key pages (§0g.2)", async ({ page, isMobile }) => {
    await page.goto("/learn/explainers/how-the-internet-delivers-a-message");
    const step = page.locator("[data-step-diagram] [data-term-btn]").first();
    await page.locator("[data-step-diagram]").scrollIntoViewIfNeeded();
    await expect(step).toBeVisible();
    if (isMobile) await step.tap(); else await step.hover();
    await expect(page.locator("#" + (await step.getAttribute("aria-controls")))).toBeVisible();
    for (const path of ["/learn", "/learn/roadmap", "/mentorship", "/about"]) {
      await page.goto(path);
      expect(await page.locator("[data-term]").count(), path).toBeGreaterThan(0);
      const { default: AxeBuilder } = await import("@axe-core/playwright");
      const res = await new AxeBuilder({ page }).include("[data-term]").analyze();
      expect(res.violations.map((v) => v.id), path).toEqual([]);
    }
  });
});
