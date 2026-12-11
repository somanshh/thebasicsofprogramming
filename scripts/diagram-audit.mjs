// §0e.2 audit: for every explainer diagram, at several widths, step through and report the smallest rendered SVG
// text size, any text that renders below 13 px, and whether the stage/panel boxes change between steps.
// node scripts/diagram-audit.mjs <base>
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "http://localhost:8787";
const slugs = ["what-is-programming", "how-0s-and-1s-become-everything", "how-the-internet-delivers-a-message", "what-is-a-database", "what-happens-when-you-click-a-button"];
const widths = (process.env.WIDTHS ?? "390,768,1024,1280,1440").split(",").map(Number);
const b = await chromium.launch();
let bad = 0;
for (const w of widths) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 768, hasTouch: w < 768 });
  const p = await ctx.newPage();
  for (const s of slugs) {
    await p.goto(`${base}/learn/explainers/${s}`);
    const d = p.locator("[data-step-diagram]").first();
    await d.scrollIntoViewIfNeeded();
    const n = await d.locator("[data-goto]").count();
    let min = 99, small = new Set(), boxes = new Set();
    for (let i = 0; i < n; i++) {
      await d.locator(`[data-goto="${i}"]`).click();
      await p.waitForTimeout(450);
      const r = await d.evaluate((root) => {
        const out = { min: 99, small: [], box: "" };
        root.querySelectorAll("svg text").forEach((t) => {
          const cs = getComputedStyle(t);
          let el = t, vis = true;
          while (el && el.tagName !== "svg") { const c = getComputedStyle(el); if (c.visibility === "hidden" || Number(c.opacity) === 0) vis = false; el = el.parentElement; }
          if (!vis || !t.textContent.trim()) return;
          const m = t.getScreenCTM();
          const px = parseFloat(cs.fontSize) * Math.hypot(m.a, m.b);
          out.min = Math.min(out.min, px);
          if (px < 13) out.small.push(`${t.textContent.trim().slice(0, 24)}@${px.toFixed(1)}`);
        });
        const st = root.querySelector(".sd-stage").getBoundingClientRect();
        const pn = root.querySelector(".sd-steps").getBoundingClientRect();
        out.box = [st.width, st.height, pn.width, pn.height].map((x) => Math.round(x)).join("x");
        return out;
      });
      min = Math.min(min, r.min); r.small.forEach((x) => small.add(x)); boxes.add(r.box);
    }
    const okText = min >= 13, okBox = boxes.size === 1;
    if (!okText || !okBox) bad++;
    console.log(`${w} ${s.padEnd(38)} minText=${min.toFixed(1)} ${okText ? "ok" : "SMALL"} boxes=${[...boxes].join("|")} ${okBox ? "stable" : "SHIFT"}${small.size ? " small: " + [...small].slice(0, 6).join(", ") : ""}`);
  }
  await ctx.close();
}
await b.close();
console.log(bad ? `FAIL ${bad}` : "ALL OK");
