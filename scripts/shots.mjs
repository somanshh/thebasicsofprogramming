// Evidence screenshots: node scripts/shots.mjs <baseURL> <outDir> <label> [paths...]
// Captures desktop 1440×900 and mobile 390×844 in light and dark (viewport shots + full page).
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const [base, out, label, ...rest] = process.argv.slice(2);
const paths = rest.length ? rest : ["/", "/about", "/learn", "/mentorship", "/contact"];
const full = process.env.FULL !== "0";
mkdirSync(out, { recursive: true });
const args = process.env.RESOLVE ? [`--host-resolver-rules=${process.env.RESOLVE}`] : [];
const browser = await chromium.launch({ args });
const sizes = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
for (const [dev, viewport] of Object.entries(sizes)) {
  for (const theme of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: dev === "mobile" ? 2 : 1, isMobile: dev === "mobile", hasTouch: dev === "mobile" });
    await ctx.addInitScript(([k, t]) => { try { localStorage.setItem(k, t); } catch {} }, [process.env.THEME_KEY ?? "tbop-theme", theme]);
    const page = await ctx.newPage();
    for (const p of paths) {
      const slug = p === "/" ? "home" : p.replace(/^\//, "").replace(/[/?#=&]+/g, "_");
      await page.goto(base + p, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(out, `${label}-${slug}-${dev}-${theme}.png`), fullPage: full });
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`shots: ${paths.length} paths × 4 → ${out}`);
