import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

export default defineConfig(async () => {
  const migrations = await readD1Migrations(fileURLToPath(new URL("./migrations", import.meta.url)));
  return {
    plugins: [
      cloudflareTest({
        config: false,
        miniflare: {
          compatibilityDate: "2026-12-01",
          compatibilityFlags: ["nodejs_compat"],
          d1Databases: ["DB"],
          bindings: {
            TEST_MIGRATIONS: migrations,
            TBOP_ENV: "test",
            SITE_URL: "http://localhost",
            EMAIL_MODE: "log",
            CONTACT_EMAIL: "learn@thebasicsofprogramming.com",
            FORWARD_TO_EMAIL: "admin@example.com",
            TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
            ADMIN_PASSWORD: "test-admin-password",
            SESSION_SECRET: "test-session-secret-0123456789abcdef",
            RESEND_API_KEY: "",
            UPI_ID: "test-payee@upi",
            UPI_PAYEE_NAME: "Test Payee",
            // Obviously fake bank details (never real ones in tests).
            BANK_ACCOUNT_NAME: "TEST ACCOUNT",
            BANK_ACCOUNT_NUMBER: "000000001234",
            BANK_ACCOUNT_TYPE: "Savings",
            BANK_NAME: "Example Test Bank",
            BANK_IFSC: "TEST0000001",
            BANK_SWIFT: "TESTINBBXXX",
          },
        },
      }),
    ],
    resolve: { alias: { "~": fileURLToPath(new URL("./src", import.meta.url)) } },
    test: { include: ["tests/unit/**/*.test.ts", "tests/api/**/*.test.ts"], setupFiles: ["./tests/setup.ts"] },
  };
});
