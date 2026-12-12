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
  const show = (w: HTMLElement) => {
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
