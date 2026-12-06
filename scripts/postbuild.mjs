// Post-build step:
// 1. Collect sha256 hashes of every inline <script> in the prerendered HTML.
// 2. Inject them into the Worker bundle so the CSP can allow exactly those scripts (no 'unsafe-inline').
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIST = "dist";
const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

const files = walk(DIST);
const html = files.filter((f) => f.endsWith(".html") && !f.includes("_worker.js"));
const hashes = new Set();
const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
for (const file of html) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(re)) {
    const attrs = m[1];
    if (/type=["']?application\/(ld\+)?json/i.test(attrs)) continue;
    const body = m[2];
    if (!body.trim()) continue;
    hashes.add("sha256-" + createHash("sha256").update(body, "utf8").digest("base64"));
  }
}
const list = [...hashes].sort();
const literal = JSON.stringify(JSON.stringify(list));
let patched = 0;
for (const f of files.filter((f) => f.includes("_worker.js") && /\.(m?js)$/.test(f))) {
  const src = readFileSync(f, "utf8");
  if (src.includes('"__CSP_SCRIPT_HASHES__"')) {
    writeFileSync(f, src.replaceAll('"__CSP_SCRIPT_HASHES__"', literal));
    patched++;
  }
}
if (!patched) {
  console.error("postbuild: CSP placeholder not found in worker bundle");
  process.exit(1);
}
writeFileSync(join(DIST, "_worker.js", "csp-hashes.json"), JSON.stringify(list, null, 2));
console.log(`postbuild: ${list.length} inline script hash(es) from ${html.length} pages → ${patched} worker file(s)`);
