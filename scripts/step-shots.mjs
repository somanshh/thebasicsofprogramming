// Capture every step of every explainer diagram + a contact sheet per explainer/width/theme.
// node scripts/step-shots.mjs <base> <outDir> [widths] [themes]
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
const [base, outRaw, w = "1440,390", th = "light,dark"] = process.argv.slice(2);
const out = resolve(outRaw);
mkdirSync(out, { recursive: true });
const slugs = (process.env.SLUGS ?? "what-is-programming,how-0s-and-1s-become-everything,how-the-internet-delivers-a-message,what-is-a-database,what-happens-when-you-click-a-button").split(",");
const b = await chromium.launch();
for (const width of w.split(",").map(Number)) for (const theme of th.split(",")) {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: width < 768 });
  await ctx.addInitScript((t) => localStorage.setItem("tbop-theme", t), theme);
  const p = await ctx.newPage();
  for (const s of slugs) {
    await p.goto(`${base}/learn/explainers/${s}`);
    await p.addStyleTag({ content: "body > header, [data-by-badge] { visibility: hidden !important; }" });
    const d = p.locator("[data-step-diagram]").first();
    await d.scrollIntoViewIfNeeded();
    const n = await d.locator("[data-goto]").count();
    const files = [];
    for (let i = 0; i < n; i++) {
      await d.locator(`[data-goto="${i}"]`).click();
      await p.waitForTimeout(700);
      const f = join(out, `${s}-${width}-${theme}-s${i + 1}.png`);
      await d.screenshot({ path: f });
      files.push(f);
    }
    const sheet = await ctx.newPage();
    const cols = width < 768 ? 4 : 2;
    await sheet.setViewportSize({ width: 1800, height: 1000 });
    await sheet.setContent(`<body style="margin:0;background:#777;display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px">${files.map((f) => `<img style="width:100%" src="data:image/png;base64,${readFileSync(f).toString("base64")}">`).join("")}</body>`);
    await sheet.waitForTimeout(300);
    await sheet.screenshot({ path: join(out, `sheet-${s}-${width}-${theme}.png`), fullPage: true });
    await sheet.close();
  }
  await ctx.close();
}
await b.close();
console.log("done", out);
