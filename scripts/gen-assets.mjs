// One-off asset generator (outputs are committed): favicons, manifest icons, headshot sizes, default OG image.
// Usage: node scripts/gen-assets.mjs [path/to/headshot.jpg]
import sharp from "sharp";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { chromium } from "@playwright/test";

const MONO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0B0B0F"/><path d="M22 17c-4 0-5.5 1.8-5.5 5.4v5.2c0 2.3-1 3.4-3.2 3.4v2c2.2 0 3.2 1.1 3.2 3.4v5.2c0 3.6 1.5 5.4 5.5 5.4" fill="none" stroke="#FAFAF7" stroke-width="3.2" stroke-linecap="round"/><path d="M42 17c4 0 5.5 1.8 5.5 5.4v5.2c0 2.3 1 3.4 3.2 3.4v2c-2.2 0-3.2 1.1-3.2 3.4v5.2c0 3.6-1.5 5.4-5.5 5.4" fill="none" stroke="#FAFAF7" stroke-width="3.2" stroke-linecap="round"/><path d="M27.5 18.5v26.5M27.5 33.5c0-4.4 2.6-6.6 5.6-6.6s5.6 2.4 5.6 9.1-2.6 9.1-5.6 9.1-5.6-2.2-5.6-6.6" fill="none" stroke="#F59E0B" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
writeFileSync("public/favicon.svg", MONO);
const svg = Buffer.from(MONO);
for (const [size, name] of [[16, "favicon-16.png"], [32, "favicon-32.png"], [180, "apple-touch-icon.png"], [192, "icon-192.png"], [512, "icon-512.png"]]) {
  await sharp(svg, { density: 1200 }).resize(size, size).png().toFile(`public/${name}`);
}
// maskable: monogram on full-bleed ink with safe padding
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#0B0B0F" } })
  .composite([{ input: await sharp(svg, { density: 1200 }).resize(360, 360).png().toBuffer(), gravity: "center" }])
  .png().toFile("public/icon-maskable-512.png");

const head = process.argv[2];
if (head && existsSync(head)) {
  for (const w of [96, 192, 384]) {
    const base = sharp(head).rotate().extract({ left: 60, top: 80, width: 960, height: 960 }) // head-and-shoulders: face ≈ 52% of the frame (§0d.6).resize(w, w);
    await base.clone().avif({ quality: 55 }).toFile(`public/images/somansh-${w}.avif`);
    await base.clone().webp({ quality: 78 }).toFile(`public/images/somansh-${w}.webp`);
    await base.clone().jpeg({ quality: 80, mozjpeg: true }).toFile(`public/images/somansh-${w}.jpg`);
  }
}

// Default OG image, rendered with the real Geist fonts.
const font = (p) => readFileSync(p).toString("base64");
const geist = font("node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2");
const mono = font("node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2");
const layers = [["what you see", "#F59E0B"], ["javascript", "#A855F7"], ["the network", "#3B82F6"], ["the api", "#14B8A6"], ["the database", "#22C55E"], ["the cpu", "#EF4444"], ["0s and 1s", "#64748B"]];
const html = `<!doctype html><html><head><style>
@font-face{font-family:G;src:url(data:font/woff2;base64,${geist}) format("woff2");font-weight:100 900}
@font-face{font-family:M;src:url(data:font/woff2;base64,${mono}) format("woff2");font-weight:100 900}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#0B0B0F;color:#FAFAF7;font-family:G;display:flex;padding:72px 80px;gap:56px;position:relative;overflow:hidden}
.l{flex:1;display:flex;flex-direction:column;justify-content:space-between}
.wm{font-family:M;font-size:26px;display:flex;align-items:center;gap:18px}.wm b{border-bottom:3px solid #F59E0B;padding-bottom:2px}
h1{font-size:64px;line-height:1.04;letter-spacing:-.035em;font-weight:600}h1 em{font-style:normal;color:#F59E0B}
p{font-family:M;font-size:22px;color:#A8A29E}
.r{width:360px;display:flex;flex-direction:column;justify-content:center;gap:10px}
.s{height:52px;border-radius:12px;display:flex;align-items:center;padding:0 18px;font-family:M;font-size:20px;color:#0B0B0F;font-weight:500}
.bits{position:absolute;right:-20px;bottom:-30px;font-family:M;font-size:15px;color:#2A2A31;letter-spacing:.3em;width:600px;line-height:1.5}
</style></head><body>
<div class="l"><div class="wm">${MONO.replace("<svg", '<svg width="56" height="56"')}<span>the <b>basics</b> of programming</span></div>
<h1>Everything in tech is layers on top of <em>0s and 1s.</em></h1><p>thebasicsofprogramming.com</p></div>
<div class="r">${layers.map(([t, c], i) => `<div class="s" style="background:${c};margin-left:${i * 6}px;opacity:${1 - i * 0.04}">${t}</div>`).join("")}</div>
</body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "public/og/default.png" });
await browser.close();
console.log("assets generated");
