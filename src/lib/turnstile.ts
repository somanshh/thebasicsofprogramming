const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface TurnstileResult { success: boolean; codes: string[] }

/** Server-side Turnstile verification. Network errors count as failure (fail closed). */
export async function verifyTurnstile(token: string | undefined, secret: string, ip?: string, fetcher: typeof fetch = fetch): Promise<TurnstileResult> {
  if (!token) return { success: false, codes: ["missing-input-response"] };
  if (!secret) return { success: false, codes: ["missing-input-secret"] };
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  if (ip) body.append("remoteip", ip);
  try {
    const res = await fetcher(SITEVERIFY, { method: "POST", body });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    return { success: data.success === true, codes: data["error-codes"] ?? [] };
  } catch {
    return { success: false, codes: ["internal-error"] };
  }
}
