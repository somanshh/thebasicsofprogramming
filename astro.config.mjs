// @ts-check
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

/** local | staging | production — chooses canonical origin and the public Turnstile key at build time. */
const TBOP_ENV = process.env.TBOP_ENV ?? "local";
const SITES = {
  production: "https://thebasicsofprogramming.com",
  staging: "https://tbop-platform-staging.thebasicsofprograming.workers.dev",
  local: "http://localhost:8787",
};

export default defineConfig({
  site: SITES[TBOP_ENV] ?? SITES.local,
  output: "static",
  trailingSlash: "never",
  build: { format: "file" },
  adapter: cloudflare({
    imageService: "compile",
    workerEntryPoint: { path: "src/worker.ts" },
    platformProxy: { enabled: true, environment: "staging" },
  }),
  // Sessions are unused; the memory driver avoids requiring a SESSION KV namespace.
  session: { driver: "memory" },
  integrations: [
    mdx(),
    sitemap({
      // /reviews is SSR and noindex until enough reviews are approved, so it lives in a dynamic
      // sitemap (src/pages/sitemap-reviews.xml.ts) that lists it only while it is indexable (§0d.11).
      filter: (page) => !/\/(admin|api|share-your-story|somansh|reviews|newsletter|404|500)(\/|$)/.test(page) && !/\/remember\/?$/.test(page),
      customSitemaps: [`${SITES[TBOP_ENV] ?? SITES.local}/sitemap-reviews.xml`],
    }),
  ],
  markdown: {
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" } },
  },
  prefetch: { prefetchAll: false, defaultStrategy: "hover" },
  vite: {
    // @tailwindcss/vite is typed against a newer Vite than Astro 5 bundles; runtime-compatible.
    plugins: [/** @type {any} */ (tailwindcss())],
    // Never inline processed scripts: every inline script must be hashable for the CSP (scripts/postbuild.mjs).
    build: { assetsInlineLimit: 0 },
    define: { "import.meta.env.PUBLIC_TBOP_ENV": JSON.stringify(TBOP_ENV), __BUILD_ID__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 12) || Date.now().toString(36)) },
  },
});
