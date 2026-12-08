// Build step (after `astro build`): per-page Open Graph images (1200×630 PNG) with satori + resvg.
// Every prerendered page whose <head> has <meta name="tbop:og" content="{json}"> (emitted by SEO.astro) gets
// dist/og/<key>.png. SSR pages can't be read from dist, so they are listed in SSR_CARDS below.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const DIST = process.argv[2] ?? "dist";
const SSR_CARDS = [
  { key: "p/reviews", kind: "page", eyebrow: "student stories", title: "Real stories from students taught by Somansh.", sub: "What felt hard before, what changed, and how it was explained." },
];

const font = (pkg, w) => readFileSync(`node_modules/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff`);
const fonts = [
  { name: "Geist", data: font("geist", 400), weight: 400, style: "normal" },
  { name: "Geist", data: font("geist", 600), weight: 600, style: "normal" },
  { name: "Geist Mono", data: font("geist-mono", 400), weight: 400, style: "normal" },
  { name: "Geist Mono", data: font("geist-mono", 600), weight: 600, style: "normal" },
];

const INK = "#18191D", PAPER = "#F3F1EC", MUTED = "#ADA8A0", ACCENT = "#F59E0B", FAINT = "#2A2B32";
const LAYERS = ["#F59E0B", "#A855F7", "#3B82F6", "#14B8A6", "#22C55E", "#EF4444", "#64748B"];

// Tiny hyperscript for satori's React-like element objects.
const h = (type, style, ...children) => ({ type, props: { style: { display: "flex", ...style }, children: children.flat().filter((c) => c !== null && c !== undefined && c !== false) } });

const monogram = (size) => ({
  type: "img",
  props: { width: size, height: size, src: `data:image/svg+xml;base64,${Buffer.from(readFileSync("public/favicon.svg")).toString("base64")}` },
});

function wordmark() {
  return h("div", { alignItems: "center", gap: 16, fontFamily: "Geist Mono", fontSize: 24, color: PAPER },
    monogram(48),
    h("div", { gap: 10 }, "the", h("div", { color: ACCENT, fontWeight: 600 }, "basics"), "of programming"));
}

function stack(width) {
  return h("div", { flexDirection: "column", gap: 10, width },
    ...LAYERS.map((c, i) => h("div", { height: 34, marginLeft: i * 8, borderRadius: 9, backgroundColor: c, opacity: 1 - i * 0.07 })));
}

const titleSize = (t, base) => (t.length > 80 ? base - 18 : t.length > 52 ? base - 10 : base);

function card(c) {
  if (c.kind === "remember") {
    return h("div", { width: 1200, height: 630, boxSizing: "border-box", backgroundColor: "#0B0B0F", color: PAPER, padding: "60px 72px", gap: 48, fontFamily: "Geist" },
      h("div", { flex: 1, flexDirection: "column", justifyContent: "space-between" },
        h("div", { fontFamily: "Geist Mono", fontSize: 22, letterSpacing: 3, color: "#FBBF24", textTransform: "uppercase" }, "Remember this"),
        h("div", { fontSize: titleSize(c.title, 58), fontWeight: 600, lineHeight: 1.14, letterSpacing: -1.5 }, c.title),
        h("div", { flexDirection: "column", gap: 18 },
          h("div", { fontSize: 24, color: MUTED }, c.sub ?? ""),
          wordmark())),
      h("div", { width: 220, flexDirection: "column", justifyContent: "center" }, stack(210)));
  }
  const explainer = c.kind === "explainer";
  return h("div", { width: 1200, height: 630, boxSizing: "border-box", backgroundColor: INK, color: PAPER, padding: "64px 72px", gap: 56, fontFamily: "Geist", position: "relative" },
    h("div", { position: "absolute", left: 0, top: 0, width: 1200, height: 8, backgroundColor: ACCENT }),
    h("div", { flex: 1, flexDirection: "column", justifyContent: "space-between" },
      wordmark(),
      h("div", { flexDirection: "column", gap: 22 },
        h("div", { fontFamily: "Geist Mono", fontSize: 22, letterSpacing: 2, color: ACCENT, textTransform: "uppercase" }, c.eyebrow ?? ""),
        h("div", { fontSize: titleSize(c.title, explainer ? 68 : 64), fontWeight: 600, lineHeight: 1.06, letterSpacing: -2, maxWidth: 760 }, c.title),
        c.sub ? h("div", { fontSize: 27, lineHeight: 1.4, color: MUTED, maxWidth: 740 }, c.sub.length > 150 ? c.sub.slice(0, 147).replace(/\s+\S*$/, "") + "…" : c.sub) : null),
      h("div", { fontFamily: "Geist Mono", fontSize: 20, color: "#8C877F" }, "thebasicsofprogramming.com")),
    h("div", { width: 250, flexDirection: "column", justifyContent: "center" }, stack(240)));
}

const unescape = (s) => s.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== "_worker.js" && name !== "pagefind") walk(p, out); }
    else if (p.endsWith(".html")) out.push(p);
  }
  return out;
};

const cards = new Map(SSR_CARDS.map((c) => [c.key, c]));
for (const file of walk(DIST)) {
  const m = readFileSync(file, "utf8").match(/<meta name="tbop:og" content="([^"]*)"/);
  if (!m) continue;
  const c = JSON.parse(unescape(m[1]));
  if (!/^[a-z0-9/-]+$/.test(c.key)) throw new Error(`og: bad key ${c.key} in ${file}`);
  cards.set(c.key, c);
}
let n = 0;
for (const c of cards.values()) {
  const svg = await satori(card(c), { width: 1200, height: 630, fonts });
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
  const out = join(DIST, "og", `${c.key}.png`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, png);
  n++;
}
console.log(`og: ${n} image(s) → ${DIST}/og/`);
