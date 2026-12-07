// Progressive form handling: client-side Zod validation (same schemas as the server), JSON POST,
// inline field errors, success state, Turnstile reset on failure.
import type { ZodTypeAny } from "zod";
import { bookingSchema, contactSchema, fieldErrors, mentorshipRequestSchema, paymentSchema, testimonialSchema, loginSchema } from "~/lib/validation";

import "./turnstile";

const SCHEMAS: Record<string, ZodTypeAny> = {
  contact: contactSchema,
  mentorship: mentorshipRequestSchema,
  testimonial: testimonialSchema,
  login: loginSchema,
  booking: bookingSchema,
  payment: paymentSchema,
};

function collect(form: HTMLFormElement): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const el of Array.from(form.elements) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[]) {
    if (!el.name || el.disabled) continue;
    const name = el.name === "cf-turnstile-response" ? "turnstileToken" : el.name;
    if (el instanceof HTMLInputElement && el.type === "checkbox") {
      if (el.dataset.array !== undefined) {
        const arr = (out[name] as string[] | undefined) ?? [];
        if (el.checked) arr.push(el.value);
        out[name] = arr;
      } else out[name] = el.checked;
      continue;
    }
    if (el instanceof HTMLInputElement && el.type === "radio") {
      if (el.checked) out[name] = el.dataset.number !== undefined ? Number(el.value) : el.value;
      continue;
    }
    if (el.value === "" && el.dataset.optional !== undefined) continue;
    out[name] = el.dataset.number !== undefined && el.value !== "" ? Number(el.value) : el.value;
  }
  return out;
}

function showErrors(form: HTMLFormElement, errors: Record<string, string>) {
  form.querySelectorAll<HTMLElement>("[data-error-for]").forEach((p) => {
    const msg = errors[p.dataset.errorFor!] ?? "";
    p.textContent = msg;
    const field = form.querySelector<HTMLElement>(`[name="${p.dataset.errorFor}"]`);
    if (field) {
      if (msg) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    }
  });
  const first = Object.keys(errors)[0];
  if (first) {
    const el = form.querySelector<HTMLElement>(`[name="${first}"]`) ?? form.querySelector<HTMLElement>(`[data-error-for="${first}"]`);
    el?.focus?.();
    el?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }
}

function setStatus(form: HTMLFormElement, msg: string, kind: "error" | "info" = "error") {
  const s = form.querySelector<HTMLElement>("[data-form-status]");
  if (s) { s.textContent = msg; s.dataset.kind = kind; }
}

export function enhance(form: HTMLFormElement, opts: { onSuccess?: (data: unknown) => void } = {}) {
  const schema = SCHEMAS[form.dataset.schema ?? ""];
  const endpoint = form.dataset.api!;
  form.noValidate = true;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus(form, "");
    const data = collect(form);
    if (form.dataset.transform) (window as unknown as Record<string, (d: Record<string, unknown>) => void>)[form.dataset.transform]?.(data);
    if (schema) {
      const r = schema.safeParse(data);
      if (!r.success) {
        const errs = fieldErrors(r.error);
        showErrors(form, errs);
        if (errs.turnstileToken && Object.keys(errs).length === 1) setStatus(form, "Please complete the verification above.");
        return;
      }
    }
    showErrors(form, {});
    const btn = form.querySelector<HTMLButtonElement>("[type=submit]");
    const label = btn?.innerHTML;
    if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.textContent = "Sending…"; }
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(data) });
      const body = (await res.json().catch(() => ({}))) as { error?: { code?: string; message: string; fields?: Record<string, string> } };
      if (res.ok) {
        if (opts.onSuccess) opts.onSuccess(body);
        else {
          const success = document.getElementById(form.dataset.success ?? "");
          form.hidden = true;
          if (success) { success.hidden = false; success.focus(); }
        }
        return;
      }
      // A page can preventDefault() to show its own message instead of the status line.
      const handled = !form.dispatchEvent(new CustomEvent("form:error", { detail: body.error ?? null, cancelable: true }));
      if (body.error?.fields) showErrors(form, body.error.fields);
      setStatus(form, handled ? "" : body.error?.message ?? "Something went wrong. Please try again.");
      window.turnstile?.reset();
    } catch {
      setStatus(form, "Network error. Check your connection and try again.");
    } finally {
      if (btn) { btn.disabled = false; btn.removeAttribute("aria-busy"); if (label) btn.innerHTML = label; }
    }
  });
}

document.querySelectorAll<HTMLFormElement>("form[data-api]:not([data-manual])").forEach((f) => enhance(f));
