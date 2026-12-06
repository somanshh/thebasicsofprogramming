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

function apply(level: Level) {
  document.documentElement.dataset.depth = level;
  document.querySelectorAll<HTMLElement>("[data-depth-root]").forEach((root) => {
    root.querySelectorAll<HTMLButtonElement>("[data-level]").forEach((b) => {
      const on = b.dataset.level === level;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    root.querySelectorAll<HTMLElement>("[data-level-panel]").forEach((p) => (p.hidden = p.dataset.levelPanel !== level));
  });
}

export function setLevel(level: Level) {
  try { localStorage.setItem(KEY, level); } catch { /* ignore */ }
  apply(level);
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
      b.addEventListener("click", () => setLevel(b.dataset.level as Level));
      b.addEventListener("keydown", (e) => {
        let j = -1;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % btns.length;
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + btns.length) % btns.length;
        if (e.key === "Home") j = 0;
        if (e.key === "End") j = btns.length - 1;
        if (j >= 0) { e.preventDefault(); setLevel(btns[j]!.dataset.level as Level); btns[j]!.focus(); }
      });
    });
  });
}
