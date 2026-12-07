// Palette contrast gate (SPEC §0d.2). Reads the tokens from global.css and fails on any pair below WCAG AA.
import { readFileSync } from "node:fs";
const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");
function tokens(selector) {
  const start = css.indexOf(selector + " {");
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const light = tokens(":root");
const dark = { ...light, ...tokens('[data-theme="dark"]') };
let fails = 0;
const check = (theme, label, r, min) => {
  const ok = r >= min;
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${theme.padEnd(5)} ${label.padEnd(34)} ${r.toFixed(2)}:1 (min ${min})`);
};
for (const [name, t] of [["light", light], ["dark", dark]]) {
  for (const fg of ["ink", "muted", "subtle", "accent-strong", "success", "error"])
    for (const bg of ["paper", "surface", "surface-2"]) check(name, `${fg} on ${bg}`, ratio(t[fg], t[bg]), 4.5);
  check(name, "border-strong vs paper", ratio(t["border-strong"], t.paper), 3);
  check(name, "ink #0b0b0f on accent (buttons)", ratio("#0b0b0f", t.accent), 4.5);
  if (/^#(000000|ffffff)$/i.test(t.paper)) { fails++; console.log(`FAIL ${name} paper is pure black/white`); }
}
if (fails) { console.error(`${fails} contrast failure(s)`); process.exit(1); }
console.log("contrast: all pairs pass");
