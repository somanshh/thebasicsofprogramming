import { defineConfig, devices } from "@playwright/test";

// E2E_BASE_URL targets a deployed env (staging). Without it, the built worker runs locally via wrangler dev.
const external = process.env.E2E_BASE_URL;
const baseURL = external ?? "http://localhost:8787";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /\.prod\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /(smoke|explainers|learn)\.spec\.ts/ },
    // Post-deploy checks against production only (deploy.yml): `E2E_BASE_URL=https://… npx playwright test --project=production`.
    { name: "production", use: { ...devices["Desktop Chrome"] }, testMatch: /\.prod\.spec\.ts/ },
  ],
  webServer: external
    ? undefined
    : { command: "npx wrangler dev --env staging --port 8787", url: "http://localhost:8787/api/public/stats", reuseExistingServer: true, timeout: 120_000 },
});
