/// <reference types="astro/client" />

type Runtime = import("@astrojs/cloudflare").Runtime<Env>;

declare namespace App {
  interface Locals extends Runtime {
    isAdmin?: boolean;
  }
}

interface Env {
  TURNSTILE_SECRET_KEY: string;
  RESEND_API_KEY: string;
  ADMIN_PASSWORD: string;
  SESSION_SECRET: string;
  UPI_ID: string;
  UPI_PAYEE_NAME: string;
  FORWARD_TO_EMAIL: string;
  // Bank transfer (§0d.10): Worker secrets only. Optional so a missing one disables the admin action instead of crashing.
  BANK_ACCOUNT_NAME?: string;
  BANK_ACCOUNT_NUMBER?: string;
  BANK_ACCOUNT_TYPE?: string;
  BANK_NAME?: string;
  BANK_IFSC?: string;
  BANK_SWIFT?: string;
}
