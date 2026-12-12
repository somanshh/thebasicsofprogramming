import { describe, expect, it } from "vitest";
import { glossarySchema } from "~/lib/glossary-schema";

const raw = import.meta.glob("../../src/content/glossary/*.yaml", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const byFile = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.split("/").pop()!, v]));
const parse = (src: string) => {
  // Tiny YAML reader for our flat files: key: value / key: ["a", "b"].
  const o: Record<string, unknown> = {};
  for (const line of src.split("\n")) {
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (!m) continue;
    const v = m[2]!.trim();
    o[m[1]!] = v.startsWith("[") || v.startsWith('"') ? JSON.parse(v) : v;
  }
  return o;
};

describe("glossary (§0f.6)", () => {
  const files = Object.keys(byFile);
  it("has the starter words students ask about", () => {
    for (const id of ["dns", "ip-address", "server", "api", "http", "packet", "router", "latency", "bandwidth", "tcp", "udp", "tls", "database", "index", "query", "sql", "transaction", "compiler", "interpreter", "bit", "byte", "cpu", "ram", "cache", "algorithm", "frontend", "backend", "json", "cloud"])
      expect(files, id).toContain(`${id}.yaml`);
  });
  it.each(files)("%s is valid (≤ 25 words)", (f) => {
    const r = glossarySchema.safeParse(parse(byFile[f]!));
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });
  it("rejects a definition longer than 25 words and a bad link", () => {
    expect(glossarySchema.safeParse({ term: "x", short: Array(26).fill("word").join(" ") }).success).toBe(false);
    expect(glossarySchema.safeParse({ term: "x", short: "a short enough line", learnMore: "https://example.com" }).success).toBe(false);
  });
});
