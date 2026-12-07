// Explicit Turnstile rendering: matches the site theme and degrades to a readable message if the script fails.
type TurnstileApi = { render: (el: Element, opts: Record<string, unknown>) => string; reset: (el?: Element | string) => void };
declare global { interface Window { turnstile?: TurnstileApi; tbopTurnstileReady?: () => void } }

const boxes = [...document.querySelectorAll<HTMLElement>("[data-ts-box]")];
const fail = () => boxes.forEach((b) => {
  if (b.classList.contains("is-ready")) return;
  b.querySelector<HTMLElement>("[data-ts-loading]")!.hidden = true;
  b.querySelector<HTMLElement>("[data-ts-failed]")!.hidden = false;
});

if (boxes.length && !document.querySelector("script[data-ts-api]")) {
  window.tbopTurnstileReady = () => {
    for (const box of boxes) {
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
  };
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=tbopTurnstileReady";
  s.async = true;
  s.dataset.tsApi = "";
  s.onerror = fail;
  document.head.appendChild(s);
  setTimeout(fail, 12000);
}
export {};
