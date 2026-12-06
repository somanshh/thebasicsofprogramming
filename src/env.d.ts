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
}
