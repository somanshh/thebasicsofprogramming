import { describe, expect, it } from "vitest";
import { resourceSchema } from "~/lib/resource-schema";

const ok = { title: "Python: the official tutorial", url: "https://docs.python.org/3/tutorial/", group: "official", order: 20, why: "Clear.", forWho: "Beginners.", draft: false };

describe("resource schema (§0d.7)", () => {
  it("accepts a complete item, with or without extra links", () => {
    expect(resourceSchema.safeParse(ok).success).toBe(true);
    expect(resourceSchema.safeParse({ ...ok, links: [{ label: "Tutorial", url: "https://docs.python.org/3/tutorial/" }] }).success).toBe(true);
  });
  it.each(["title", "url", "group", "order", "why", "forWho", "draft"])("fails when %s is missing", (field) => {
    const bad: Record<string, unknown> = { ...ok };
    delete bad[field];
    expect(resourceSchema.safeParse(bad).success).toBe(false);
  });
  it("fails on a bad group, a bad URL or an unknown field", () => {
    expect(resourceSchema.safeParse({ ...ok, group: "Python" }).success).toBe(false);
    expect(resourceSchema.safeParse({ ...ok, url: "docs.python.org" }).success).toBe(false);
    expect(resourceSchema.safeParse({ ...ok, provider: "x" }).success).toBe(false);
  });
});
