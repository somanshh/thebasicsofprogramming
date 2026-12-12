// Glossary tooltips (§0f.6). One open at a time. Hover/focus open on desktop; tap toggles on touch; Esc or outside closes.
let ready = false;
export function initTerms() {
  if (ready) return;
  ready = true;
  const wraps = [...document.querySelectorAll<HTMLElement>("[data-term]")];
  if (!wraps.length) return;
  let open: HTMLElement | null = null;
  let openedAt = 0;
  let hoverTimer: number | undefined;

  const parts = (w: HTMLElement) => ({ btn: w.querySelector<HTMLButtonElement>("[data-term-btn]")!, card: w.querySelector<HTMLElement>("[data-term-card]")! });
  const place = (w: HTMLElement) => {
    const { btn, card } = parts(w);
    card.style.setProperty("--tx", "0px");
    card.dataset.place = "below";
    const b = btn.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    // Keep inside the screen horizontally (12 px margin).
    let dx = 0;
    if (c.right > vw - 12) dx = vw - 12 - c.right;
    if (c.left + dx < 12) dx = 12 - c.left;
    card.style.setProperty("--tx", `${dx}px`);
    // Flip above the line when there's no room below.
    if (b.bottom + 8 + c.height > window.innerHeight - 8 && b.top - 8 - c.height > 8) card.dataset.place = "above";
  };
  // ---- First-time hint (§0g.2) ----
  const HINT_KEY = "tbop-term-hint";
  let hint: HTMLElement | null = null;
  const seen = () => { try { return localStorage.getItem(HINT_KEY) === "seen"; } catch { return true; } };
  const dismissHint = () => {
    try { localStorage.setItem(HINT_KEY, "seen"); } catch {}
    hint?.remove();
    hint = null;
  };
  const visible = (e: HTMLElement) => !e.closest("[hidden]") && e.getClientRects().length > 0;
  if (document.querySelector("[data-explainer]") && !seen()) {
    const first = wraps.find(visible);
    if (first) {
      const io = new IntersectionObserver(([e]) => {
        if (!e?.isIntersecting || hint || seen()) return;
        io.disconnect();
        hint = document.createElement("span");
        hint.className = "term-hint";
        hint.dataset.termHint = "";
        hint.setAttribute("role", "note");
        hint.innerHTML = `<span>Dotted words have a quick explanation: hover or tap</span><button type="button" aria-label="Dismiss hint"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`;
        hint.querySelector("button")!.addEventListener("click", dismissHint);
        first.insertBefore(hint, first.firstChild); // (not prepend: the Workers types shadow Element.prepend)
        // Keep the bubble on screen horizontally.
        const r = hint.getBoundingClientRect();
        const vw = document.documentElement.clientWidth;
        let dx = 0;
        if (r.right > vw - 12) dx = vw - 12 - r.right;
        if (r.left + dx < 12) dx = 12 - r.left;
        hint.style.setProperty("--hx", `${dx}px`);
      }, { rootMargin: "0px 0px -20% 0px" });
      io.observe(first);
    }
  }

  const show = (w: HTMLElement) => {
    if (hint || !seen()) dismissHint();
    if (open && open !== w) hide(open);
    const { btn, card } = parts(w);
    if (!card.hidden) return;
    card.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    place(w);
    open = w;
    openedAt = performance.now();
  };
  const hide = (w: HTMLElement) => {
    const { btn, card } = parts(w);
    card.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (open === w) open = null;
  };

  for (const w of wraps) {
    const { btn } = parts(w);
    w.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      window.clearTimeout(hoverTimer);
      hoverTimer = window.setTimeout(() => show(w), 60);
    });
    w.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      window.clearTimeout(hoverTimer);
      hoverTimer = window.setTimeout(() => { if (!w.contains(document.activeElement)) hide(w); }, 180);
    });
    btn.addEventListener("focus", () => show(w));
    w.addEventListener("focusout", (e) => { if (!w.contains(e.relatedTarget as Node | null)) hide(w); });
    btn.addEventListener("click", () => {
      // A tap focuses (which opens) and then clicks: don't let that click close it again.
      if (open === w && performance.now() - openedAt > 350) hide(w);
      else show(w);
    });
  }
  document.addEventListener("pointerdown", (e) => { if (open && !open.contains(e.target as Node)) hide(open); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !open) return;
    const w = open;
    hide(w);
    parts(w).btn.focus({ preventScroll: true });
    openedAt = performance.now(); // focus() would reopen; keep it closed
    hide(w);
  });
  window.addEventListener("resize", () => { if (open) place(open); });
}
