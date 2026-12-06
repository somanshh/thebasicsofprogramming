import { b64url, b64urlDecode, hmacSign, hmacVerify } from "./crypto";

export const SESSION_COOKIE = "tbop_admin";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

interface Payload { sub: "admin"; exp: number; iat: number }

export async function createSessionToken(secret: string, nowMs = Date.now()): Promise<string> {
  const iat = Math.floor(nowMs / 1000);
  const payload: Payload = { sub: "admin", iat, exp: iat + SESSION_TTL_SECONDS };
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  return `${body}.${await hmacSign(secret, body)}`;
}

export async function verifySessionToken(token: string | undefined | null, secret: string, nowMs = Date.now()): Promise<boolean> {
  if (!token || !secret) return false;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return false;
  if (!(await hmacVerify(secret, body, sig))) return false;
  try {
    const p = JSON.parse(new TextDecoder().decode(b64urlDecode(body))) as Payload;
    return p.sub === "admin" && typeof p.exp === "number" && p.exp > Math.floor(nowMs / 1000);
  } catch {
    return false;
  }
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}
