import { expect, test } from "@playwright/test";

// §0d.11: every indexable page has a self-referencing canonical, a unique title and description, and exactly one <h1>.
test("indexable pages: canonical, unique title/description, one h1; sitemap never lists a noindex page", async ({ page, request }) => {
  test.skip(test.info().project.name !== "desktop", "one pass is enough");
  const index = await (await request.get("/sitemap-index.xml")).text();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  expect(maps).toContain("/sitemap-reviews.xml");
  const paths: string[] = [];
  for (const m of maps) {
    const xml = await (await request.get(m)).text();
    paths.push(...[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => new URL(x[1]!).pathname));
  }
  expect(paths.length).toBeGreaterThan(5);
  const titles = new Map<string, string>(), descs = new Map<string, string>();
  for (const p of paths) {
    await page.goto(p);
    await expect(page.locator('meta[name="robots"][content*="noindex"]'), `${p} is in the sitemap but noindex`).toHaveCount(0);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical!).pathname, `${p} canonical`).toBe(p);
    expect(await page.locator("h1").count(), `${p} h1 count`).toBe(1);
    const title = await page.title();
    const desc = (await page.locator('meta[name="description"]').getAttribute("content")) ?? "";
    expect(desc.length, `${p} description`).toBeGreaterThan(40);
    expect(titles.get(title), `${p} duplicates the title of ${titles.get(title)}`).toBeUndefined();
    expect(descs.get(desc), `${p} duplicates the description of ${descs.get(desc)}`).toBeUndefined();
    titles.set(title, p); descs.set(desc, p);
    // R3: every page has its own generated OG image (or the branded default for SSR pages), and it loads.
    const og = new URL((await page.locator('meta[property="og:image"]').getAttribute("content"))!).pathname;
    if (p !== "/") expect(og, `${p} og:image`).not.toBe("/og/default.png");
    const img = await request.get(og);
    expect(img.status(), `${p} ${og}`).toBe(200);
    expect(img.headers()["content-type"]).toContain("image/png");
  }
});

test("Remember cards: share page previews as the card itself", async ({ page, request }) => {
  test.skip(test.info().project.name !== "desktop", "one pass is enough");
  await page.goto("/learn/explainers/what-is-a-database/remember");
  await expect(page.locator("h1")).toContainText("library");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const og = new URL((await page.locator('meta[property="og:image"]').getAttribute("content"))!).pathname;
  expect(og).toBe("/og/remember/what-is-a-database.png");
  expect((await request.get(og)).status()).toBe(200);
  // The Share button falls back to copying the /remember link.
  await page.goto("/learn/explainers/what-is-a-database");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => { Object.defineProperty(navigator, "share", { value: undefined }); });
  await page.locator("[data-share]").click();
  await expect(page.locator("[data-share-label]")).toHaveText("Link copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/learn\/explainers\/what-is-a-database\/remember$/);
});

test("reviews sitemap matches the page's indexability", async ({ page, request }) => {
  test.skip(test.info().project.name !== "desktop", "one pass is enough");
  await page.goto("/reviews");
  const noindex = (await page.locator('meta[name="robots"][content*="noindex"]').count()) > 0;
  const xml = await (await request.get("/sitemap-reviews.xml")).text();
  expect(xml.includes("/reviews</loc>")).toBe(!noindex);
});

test("structured data: WebSite alternateName and Organization logo + sameAs, never GitHub", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop", "one pass is enough");
  await page.goto("/");
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const objs = blocks.map((b) => JSON.parse(b));
  const site = objs.find((o) => o["@type"] === "WebSite");
  const org = objs.find((o) => o["@type"] === "Organization");
  expect(site.name).toBe("The Basics of Programming");
  expect(site.alternateName).toEqual(["thebasicsofprogramming", "TBOP"]);
  expect(org.logo.url).toMatch(/icon-512\.png$/);
  expect(org.sameAs).toEqual(expect.arrayContaining([expect.stringContaining("youtube.com"), expect.stringContaining("instagram.com"), expect.stringContaining("linkedin.com")]));
  expect(JSON.stringify(objs)).not.toContain("github.com");
});
