// Newsletter mini-forms (footer, home, explainers). Deliberately tiny (no Zod on every page):
// the server validates everything. Turnstile loads when the visitor first focuses the form.
import { activateTurnstile } from "./turnstile";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tokenFor(form: HTMLFormElement, timeoutMs = 15000): Promise<string> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const v = form.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value;
    if (v) return v;
    await sleep(250);
  }
  return "";
}

document.querySelectorAll<HTMLFormElement>("form[data-newsletter]").forEach((form) => {
  const box = form.querySelector<HTMLElement>("[data-ts-box]");
  const input = form.querySelector<HTMLInputElement>('input[name="email"]')!;
  const err = form.querySelector<HTMLElement>('[data-error-for="email"]')!;
  const status = form.querySelector<HTMLElement>("[data-form-status]")!;
  const btn = form.querySelector<HTMLButtonElement>("[type=submit]")!;
  const done = form.parentElement?.querySelector<HTMLElement>("[data-newsletter-done]");
  const wake = () => box && activateTurnstile(box);
  form.addEventListener("focusin", wake);
  form.addEventListener("pointerenter", wake, { once: true });
  form.noValidate = true;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.textContent = "";
    const email = input.value.trim();
    if (!EMAIL.test(email)) {
      err.textContent = "Enter a valid email address";
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    err.textContent = "";
    input.removeAttribute("aria-invalid");
    wake();
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    const label = btn.textContent;
    btn.textContent = "Sending…";
    try {
      const turnstileToken = await tokenFor(form);
      if (!turnstileToken) { status.textContent = "The spam check didn't finish. Please complete it above and try again."; return; }
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ email, source: form.dataset.source ?? "other", turnstileToken }),
      });
      if (res.ok) {
        form.hidden = true;
        if (done) { done.hidden = false; done.focus(); }
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; fields?: Record<string, string> } };
      if (body.error?.fields?.email) err.textContent = body.error.fields.email;
      status.textContent = body.error?.message ?? "Something went wrong. Please try again.";
      window.turnstile?.reset();
    } catch {
      status.textContent = "Network error. Check your connection and try again.";
    } finally {
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
      btn.textContent = label;
    }
  });
});
