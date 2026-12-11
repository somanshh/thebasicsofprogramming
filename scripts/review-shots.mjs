// Design-review captures (§0e.0): node scripts/review-shots.mjs <baseURL> <outDir> <label> [paths...]
// 5 viewports × light/dark, viewport-only by default (FULL=1 for full page).
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const [base, out, label, ...rest] = process.argv.slice(2);
const paths = rest.length ? rest : ["/"];
const full = process.env.FULL === "1";
const only = process.env.SIZES ? process.env.SIZES.split(",") : null;
const themes = process.env.THEMES ? process.env.THEMES.split(",") : ["light", "dark"];
mkdirSync(out, { recursive: true });
const args = process.env.RESOLVE ? [`--host-resolver-rules=${process.env.RESOLVE}`] : [];
const browser = await chromium.launch({ args });
const sizes = { "390": [390, 844], "768": [768, 1024], "1280": [1280, 800], "1440": [1440, 900], "1920": [1920, 1080] };
for (const [name, [width, height]] of Object.entries(sizes)) {
  if (only && !only.includes(name)) continue;
  const mobile = width < 768;
  for (const theme of themes) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
    await ctx.addInitScript(([k, t]) => { try { localStorage.setItem(k, t); } catch {} }, [process.env.THEME_KEY ?? "tbop-theme", theme]);
    const page = await ctx.newPage();
    for (const p of paths) {
      const slug = p === "/" ? "home" : p.replace(/^\//, "").replace(/[/?#=&]+/g, "_");
      await page.goto(base + p, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(500);
      if (process.env.SCROLL_TO) {
        await page.locator(process.env.SCROLL_TO).first().scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(400);
      }
      await page.screenshot({ path: join(out, `${label}-${slug}-${name}-${theme}.png`), fullPage: full });
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`review-shots: ${paths.length} paths → ${out}`);
