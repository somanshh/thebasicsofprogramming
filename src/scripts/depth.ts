export type Level = "simple" | "deeper" | "engineer";
const KEY = "tbop-depth";
const LEVELS: Level[] = ["simple", "deeper", "engineer"];

export function getLevel(): Level {
  try {
    const v = localStorage.getItem(KEY) as Level | null;
    if (v && LEVELS.includes(v)) return v;
  } catch { /* ignore */ }
  return "simple";
}

function apply(level: Level, animate = false) {
  document.documentElement.dataset.depth = level;
  const smooth = animate && window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
  document.querySelectorAll<HTMLElement>("[data-depth-root]").forEach((root) => {
    // No jump when switching (§0f.5): the card animates from the old level's height to the new one.
    const card = root.querySelector<HTMLElement>("[data-depth-card]");
    const h0 = card?.offsetHeight ?? 0;
    root.querySelectorAll<HTMLButtonElement>("[data-level]").forEach((b) => {
      const on = b.dataset.level === level;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    root.querySelectorAll<HTMLElement>("[data-level-panel]").forEach((p) => (p.hidden = p.dataset.levelPanel !== level));
    if (!card || !smooth) return;
    const h1 = card.offsetHeight;
    if (Math.abs(h1 - h0) < 2) return;
    card.getAnimations().forEach((a) => a.cancel());
    card.animate([{ height: `${h0}px`, overflow: "hidden" }, { height: `${h1}px`, overflow: "hidden" }], { duration: 260, easing: "cubic-bezier(.22,.8,.3,1)" });
  });
}

export function setLevel(level: Level, anchor?: HTMLElement) {
  try { localStorage.setItem(KEY, level); } catch { /* ignore */ }
  // Deeper/Engineer also reveal detail boxes in the diagram above; keep the control exactly where it was on screen.
  const top0 = anchor?.getBoundingClientRect().top;
  apply(level, true);
  if (anchor && top0 !== undefined) {
    const dy = anchor.getBoundingClientRect().top - top0;
    if (Math.abs(dy) > 0.5) window.scrollBy({ top: dy, behavior: "instant" as ScrollBehavior });
  }
  document.dispatchEvent(new CustomEvent("tbop:depth", { detail: level }));
}

let done = false;
export function initDepth() {
  if (done) return;
  done = true;
  apply(getLevel());
  document.querySelectorAll<HTMLElement>("[data-depth-control]").forEach((ctl) => {
    const btns = [...ctl.querySelectorAll<HTMLButtonElement>("[data-level]")];
    btns.forEach((b, i) => {
      b.addEventListener("click", () => setLevel(b.dataset.level as Level, ctl));
      b.addEventListener("keydown", (e) => {
        let j = -1;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % btns.length;
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + btns.length) % btns.length;
        if (e.key === "Home") j = 0;
        if (e.key === "End") j = btns.length - 1;
        if (j >= 0) { e.preventDefault(); setLevel(btns[j]!.dataset.level as Level, ctl); btns[j]!.focus(); }
      });
    });
  });
}
