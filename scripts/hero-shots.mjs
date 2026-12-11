// Hero review captures (§0e.0): node scripts/hero-shots.mjs <base> <outDir> <label>
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const [base, out, label] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sizes = (process.env.SIZES ?? "390x844,768x1024,1280x800,1440x900,1920x1080").split(",").map((s) => s.split("x").map(Number));
const themes = (process.env.THEMES ?? "light,dark").split(",");
const browser = await chromium.launch();
for (const [w, h] of sizes) for (const t of themes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768, recordVideo: process.env.VIDEO && w === 1440 && t === "light" ? { dir: out, size: { width: w, height: h } } : undefined });
  await ctx.addInitScript((t) => localStorage.setItem("tbop-theme", t), t);
  const p = await ctx.newPage();
  await p.goto(base + "/", { waitUntil: "load" });
  const panel = p.locator("[data-peel]");
  if (w < 1024) await panel.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const shot = async (n) => (w < 1024 ? panel.screenshot({ path: `${out}/${label}-${n}-${w}-${t}.png` }) : p.screenshot({ path: `${out}/${label}-${n}-${w}-${t}.png` }));
  await shot("intro");
  await p.locator("[data-peel-trigger]").click();
  await p.waitForTimeout(Number(process.env.AT ?? 4400));
  await shot("play");
  await p.waitForTimeout(12000);
  await shot("end");
  await ctx.close();
}
await browser.close();
