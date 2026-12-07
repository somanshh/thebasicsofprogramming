import { expect, test } from "@playwright/test";

// §0d.12: Cloudflare Web Analytics uses automatic injection on the zone (browsers only; curl gets no beacon).
// After every production deploy: the injected beacon script is on the page and /cdn-cgi/rum accepts beacons.
test("production: injected Web Analytics beacon is present and /cdn-cgi/rum returns 2xx", async ({ page, baseURL }) => {
  test.skip(!baseURL?.startsWith("https://thebasicsofprogramming.com"), "production only");
  const rum: number[] = [];
  page.on("response", (r) => { if (r.url().includes("/cdn-cgi/rum")) rum.push(r.status()); });
  await page.goto("/learn", { waitUntil: "networkidle" });
  await expect(page.locator('script[src*="static.cloudflareinsights.com/beacon.min.js"]')).toHaveCount(1); // exactly one: no double counting
  await page.goto("/about", { waitUntil: "networkidle" }); // leaving /learn flushes its beacon
  await expect.poll(() => rum.length, { timeout: 15_000 }).toBeGreaterThan(0);
  expect(rum.every((s) => s >= 200 && s < 300), `rum statuses ${rum.join(",")}`).toBe(true);
});
