// Full-page screenshots for visual review. Usage: node scripts/shots.mjs [baseUrl] [paths...]
// Env: SHOT_MODES="desktop-light,mobile-dark" (default all four), SHOT_DIR (default ../screenshots)
import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:8787";
const paths = process.argv.slice(3).length ? process.argv.slice(3) : ["/"];
const dir = process.env.SHOT_DIR ?? "../screenshots";
mkdirSync(dir, { recursive: true });
const modes = (process.env.SHOT_MODES ?? "desktop-light,desktop-dark,mobile-light,mobile-dark").split(",");
const browser = await chromium.launch();
for (const mode of modes) {
  const [device, theme] = mode.split("-");
  const ctx = await browser.newContext({
    ...(device === "mobile" ? devices["Pixel 7"] : { viewport: { width: 1440, height: 900 } }),
    colorScheme: theme,
    reducedMotion: process.env.REDUCED ? "reduce" : "no-preference",
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const p of paths) {
    await page.goto(base + p, { waitUntil: "load" });
    await page.waitForTimeout(400);
    const name = (p === "/" ? "home" : p.replace(/^\//, "").replace(/[\/#?=]/g, "_")) + `--${mode}.png`;
    await page.screenshot({ path: `${dir}/${name}`, fullPage: true });
  }
  if (errors.length) console.log(mode, "console errors:", errors.slice(0, 5));
  await ctx.close();
}
await browser.close();
console.log("shots done");
