// Explicit Turnstile rendering: matches the site theme and degrades to a readable message if the script fails.
// Boxes marked data-ts-lazy (e.g. the footer newsletter form) load Cloudflare's script only when activated,
// so pages don't pay for it until someone starts typing.
type TurnstileApi = { render: (el: Element, opts: Record<string, unknown>) => string; reset: (el?: Element | string) => void };
declare global { interface Window { turnstile?: TurnstileApi; tbopTurnstileReady?: () => void } }

let state: "idle" | "loading" | "ready" = "idle";
const pending: HTMLElement[] = [];

function fail(boxes: HTMLElement[]) {
  boxes.forEach((b) => {
    if (b.classList.contains("is-ready")) return;
    b.querySelector<HTMLElement>("[data-ts-loading]")!.hidden = true;
    b.querySelector<HTMLElement>("[data-ts-failed]")!.hidden = false;
  });
}

function renderBox(box: HTMLElement) {
  const el = box.querySelector<HTMLElement>("[data-ts]")!;
  window.turnstile!.render(el, {
    sitekey: el.dataset.sitekey,
    action: el.dataset.action || undefined,
    theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
    size: "flexible",
    "response-field-name": "cf-turnstile-response",
  });
  box.classList.add("is-ready");
}

function load() {
  if (state !== "idle") return;
  state = "loading";
  window.tbopTurnstileReady = () => {
    state = "ready";
    pending.splice(0).forEach(renderBox);
  };
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=tbopTurnstileReady";
  s.async = true;
  s.dataset.tsApi = "";
  s.onerror = () => fail(pending);
  document.head.appendChild(s);
  setTimeout(() => { if (state !== "ready") fail(pending); }, 12000);
}

/** Show and render one Turnstile box (idempotent). */
export function activateTurnstile(box: HTMLElement) {
  if (box.dataset.tsActive) return;
  box.dataset.tsActive = "1";
  if (state === "ready") renderBox(box);
  else { pending.push(box); load(); }
}

document.querySelectorAll<HTMLElement>("[data-ts-box]:not([data-ts-lazy])").forEach(activateTurnstile);
