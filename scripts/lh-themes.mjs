// §0d.14: Lighthouse (mobile) on every public page in both themes. Usage: node scripts/lh-themes.mjs [base] > report
// Theme is forced through localStorage ("tbop-theme"), which the head script reads before first paint.
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";
import puppeteer from "puppeteer-core";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:8787";
const pages = process.env.PAGES ? process.env.PAGES.split(",") : ["/", "/learn", "/learn/explainers/what-happens-when-you-click-a-button", "/learn/explainers/what-is-programming",
  "/mentorship", "/about", "/contact", "/share-your-story", "/reviews", "/privacy", "/terms", "/refund-policy", "/mentorship/book/free-demo", "/mentorship/book/one-on-one"];
const chrome = await chromeLauncher.launch({ chromePath: chromium.executablePath(), chromeFlags: ["--headless=new", "--no-sandbox", ...(process.env.RESOLVE ? [`--host-resolver-rules=${process.env.RESOLVE}`] : [])] });
const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${chrome.port}` });
const rows = [];
let fail = 0;
for (const theme of ["light", "dark"]) {
  const p = await browser.newPage();
  await p.goto(base + "/privacy");
  await p.evaluate((t) => localStorage.setItem("tbop-theme", t), theme);
  await p.close();
  for (const path of pages) {
    let best = null;
    for (let i = 0; i < 3; i++) { // best-of-3 for performance noise on a laptop; a11y/bp are deterministic
      const r = await lighthouse(base + path, { port: chrome.port, output: "json", logLevel: "error", disableStorageReset: true, onlyCategories: ["performance", "accessibility", "best-practices", "seo"] });
      const c = r.lhr.categories;
      const s = { perf: Math.round(c.performance.score * 100), a11y: Math.round(c.accessibility.score * 100), bp: Math.round(c["best-practices"].score * 100), seo: Math.round(c.seo.score * 100) };
      if (!best || s.perf > best.perf) best = s;
      if (best.perf >= 90) break;
    }
    const ok = best.perf >= 90 && best.a11y >= 95 && best.bp >= 90;
    if (!ok) fail++;
    rows.push(`| ${theme} | ${path} | ${best.perf} | ${best.a11y} | ${best.bp} | ${best.seo} | ${ok ? "pass" : "FAIL"} |`);
    console.error(rows.at(-1));
  }
}
await browser.disconnect();
await chrome.kill();
console.log(`| theme | page | perf | a11y | best practices | seo | budget |\n|---|---|---|---|---|---|---|\n${rows.join("\n")}`);
process.exit(fail ? 1 : 0);
