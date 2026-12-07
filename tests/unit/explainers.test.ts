import { describe, expect, it } from "vitest";
import { EXPLAINER_SLUGS } from "~/lib/explainers";

const files = import.meta.glob("../../src/content/explainers/*.mdx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const front = (src: string, key: string) => src.match(new RegExp(`^${key}:\\s*"?([^"\\n]+)"?`, "m"))?.[1]?.trim();

describe("explainer slugs", () => {
  it("EXPLAINER_SLUGS matches the published explainers in roadmap order", () => {
    const published = Object.values(files)
      .filter((s) => front(s, "draft") !== "true")
      .map((s) => ({ slug: front(s, "slug")!, order: Number(front(s, "order")) }))
      .sort((a, b) => a.order - b.order)
      .map((x) => x.slug);
    expect([...EXPLAINER_SLUGS]).toEqual(published);
  });
  it("never uses a chai or tea-stall analogy (§0d.9)", () => {
    for (const [f, s] of Object.entries(files)) expect(s, f).not.toMatch(/\bchai\b|tea[- ]stall/i);
  });
});
