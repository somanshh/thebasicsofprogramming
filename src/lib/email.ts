/**
 * Email via the Resend REST API.
 * EMAIL_MODE: "live" sends to real recipients; "test" redirects every email to delivered@resend.dev;
 * "log" (local dev / CI without a key) sends nothing and only logs the subject.
 * Failures are logged and never thrown: callers save data first, then email.
 */
export interface EmailEnv { RESEND_API_KEY?: string; EMAIL_MODE?: string; CONTACT_EMAIL?: string }
export interface EmailMessage { to: string; subject: string; html: string; text: string; replyTo?: string; tags?: string[]; headers?: Record<string, string> }
export interface SendResult { ok: boolean; mode: string; id?: string; error?: string; to: string }

export const TEST_RECIPIENT = "delivered@resend.dev";

export function resolveRecipient(mode: string | undefined, to: string): string {
  return mode === "live" ? to : TEST_RECIPIENT;
}

export async function sendEmail(env: EmailEnv, msg: EmailMessage, fetcher: typeof fetch = fetch): Promise<SendResult> {
  const mode = env.EMAIL_MODE ?? "test";
  const to = resolveRecipient(mode, msg.to);
  const from = `The Basics of Programming <${env.CONTACT_EMAIL ?? "learn@thebasicsofprogramming.com"}>`;
  if (mode === "log" || !env.RESEND_API_KEY) {
    console.log(`[email:${mode}] would send "${msg.subject}"`);
    return { ok: true, mode: "log", to };
  }
  try {
    const res = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        subject: mode === "live" ? msg.subject : `[${mode}] ${msg.subject}`,
        html: msg.html,
        text: msg.text,
        reply_to: msg.replyTo ?? env.CONTACT_EMAIL,
        tags: (msg.tags ?? []).map((t) => ({ name: "category", value: t })),
        ...(msg.headers ? { headers: msg.headers } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      console.error(`[email] Resend ${res.status}: ${data.message ?? "unknown error"}`);
      return { ok: false, mode, to, error: data.message ?? String(res.status) };
    }
    return { ok: true, mode, to, id: data.id };
  } catch (e) {
    console.error("[email] send failed", e instanceof Error ? e.message : e);
    return { ok: false, mode, to, error: "network" };
  }
}
