// R6 evidence captures: node scripts/r6-shots.mjs <platformBase> <portfolioBase> <outDir> <label>
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const [pbase, fbase, out, label] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const only = (process.env.ONLY ?? "hero,term,bento,work,extra").split(",");
const browser = await chromium.launch({ args: process.env.RESOLVE ? [`--host-resolver-rules=${process.env.RESOLVE}`] : [] });
const ctxFor = async (w, h, t, key, video) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768, recordVideo: video ? { dir: out, size: { width: w, height: h } } : undefined });
  await ctx.addInitScript(([k, t]) => localStorage.setItem(k, t), [key, t]);
  return ctx;
};
for (const t of ["light", "dark"]) {
  if (only.includes("hero")) for (const [w, h] of [[1440, 900], [390, 844]]) {
    const ctx = await ctxFor(w, h, t, "tbop-theme", t === "light" && w === 1440 && process.env.VIDEO);
    const p = await ctx.newPage();
    await p.goto(pbase + "/", { waitUntil: "load" });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/${label}-hero-${w}-${t}-1-intro.png` });
    await p.locator("[data-peel-trigger]").first().click();
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${out}/${label}-hero-${w}-${t}-2-expanding.png` });
    await p.waitForTimeout(4500);
    await p.screenshot({ path: `${out}/${label}-hero-${w}-${t}-3-layer.png` });
    await p.waitForTimeout(12000);
    await p.screenshot({ path: `${out}/${label}-hero-${w}-${t}-4-end.png` });
    await ctx.close();
  }
  if (only.includes("term")) for (const [w, h] of [[1440, 900], [390, 844]]) {
    const ctx = await ctxFor(w, h, t, "tbop-theme");
    const p = await ctx.newPage();
    await p.goto(pbase + "/learn/explainers/how-the-internet-delivers-a-message/", { waitUntil: "load" });
    const term = p.locator("[data-term]").first();
    if (await term.count()) { await term.scrollIntoViewIfNeeded(); await p.mouse.wheel(0, -200); await p.waitForTimeout(400); }
    await p.screenshot({ path: `${out}/${label}-term-${w}-${t}.png` });
    await ctx.close();
  }
  if (only.includes("bento")) for (const [w, h] of [[1280, 800], [1440, 900], [1920, 1080], [390, 844]]) {
    const ctx = await ctxFor(w, h, t, process.env.PKEY ?? "theme");
    const p = await ctx.newPage();
    await p.goto(fbase + "/", { waitUntil: "load" });
    await p.waitForTimeout(3000);
    await p.screenshot({ path: `${out}/${label}-bento-${w}-${t}.png`, fullPage: w < 768 ? false : false });
    await ctx.close();
  }
  if (only.includes("work")) for (const [w, h] of [[1440, 900], [390, 844]]) {
    const ctx = await ctxFor(w, h, t, process.env.PKEY ?? "theme");
    const p = await ctx.newPage();
    await p.goto(fbase + "/", { waitUntil: "load" });
    await p.waitForTimeout(1000);
    await p.screenshot({ path: `${out}/${label}-full-${w}-${t}.png`, fullPage: true });
    await ctx.close();
  }
  // After-only extras: open tooltip, reduced-motion hero, Experience timeline, projects deck, name-tile shimmer.
  if (only.includes("extra")) {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const ctx = await ctxFor(w, h, t, "tbop-theme");
      const p = await ctx.newPage();
      await p.goto(pbase + "/learn/explainers/what-is-a-database", { waitUntil: "load" });
      const btn = p.locator("[data-term]:visible [data-term-btn]").first();
      await btn.scrollIntoViewIfNeeded(); await p.mouse.wheel(0, -150); await p.waitForTimeout(500);
      await p.screenshot({ path: `${out}/${label}-term-hint-${w}-${t}.png` });
      if (w < 768) await btn.tap(); else await btn.hover();
      await p.waitForTimeout(400);
      await p.screenshot({ path: `${out}/${label}-term-open-${w}-${t}.png` });
      await ctx.close();
      const rm = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", isMobile: w < 768, hasTouch: w < 768 });
      await rm.addInitScript((t) => localStorage.setItem("tbop-theme", t), t);
      const q = await rm.newPage();
      await q.goto(pbase + "/", { waitUntil: "load" });
      await q.locator("[data-peel-trigger]").first().click();
      await q.waitForTimeout(1500);
      await q.screenshot({ path: `${out}/${label}-hero-reduced-${w}-${t}.png` });
      await rm.close();
    }
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const ctx = await ctxFor(w, h, t, process.env.PKEY ?? "theme");
      const p = await ctx.newPage();
      await p.goto(fbase + "/", { waitUntil: "load" });
      await p.waitForTimeout(2000);
      if (w >= 768) {
        await p.mouse.move(400, 450); await p.waitForTimeout(450);
        await p.screenshot({ path: `${out}/${label}-name-shimmer-${w}-${t}.png` });
      }
      await p.locator("[data-now-link]").click();
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `${out}/${label}-experience-${w}-${t}.png` });
      if (w >= 768) {
        await p.locator("[data-cy-jump='1']").click();
        await p.waitForTimeout(1500);
        await p.screenshot({ path: `${out}/${label}-projects-${w}-${t}.png` });
      }
      await ctx.close();
    }
  }
}
await browser.close();
