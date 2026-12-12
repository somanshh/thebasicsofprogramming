// Home hero layer peel (§0e.1, §0f.1). States: "intro" (collapsed invitation) → "play" (one layer at a time).
// The card expands/collapses with a ~400 ms height animation; the hero's left column is pinned meanwhile so it never
// jumps. Bit (one mascot) hops from beside "Click me" onto each active layer and waves at the end.
export const STEP_MS = 1800;
const EXPAND_MS = 400;
const HOP_MS = 420;

export function initPeel(peel: HTMLElement) {
  const q = <T extends HTMLElement>(s: string) => peel.querySelector<T>(s)!;
  const rows = [...peel.querySelectorAll<HTMLElement>("[data-row]")];
  const status = q("[data-peel-status]");
  const count = q("[data-peel-count]");
  const nowText = q("[data-peel-now-text]");
  const trigger = q<HTMLButtonElement>("[data-peel-trigger]");
  const controls = q("[data-peel-controls]");
  const end = q("[data-peel-end]");
  const prev = q<HTMLButtonElement>("[data-peel-prev]");
  const next = q<HTMLButtonElement>("[data-peel-next]");
  const pause = q<HTMLButtonElement>("[data-peel-pause]");
  const replay = q<HTMLButtonElement>("[data-peel-replay]");
  const closeBtn = q<HTMLButtonElement>("[data-peel-close]");
  const bar = q("[data-peel-bar]");
  const track = q("[data-peel-track]");
  const hop = peel.querySelector<HTMLElement>("[data-peel-mascot]");
  const bitEl = hop?.querySelector<HTMLElement>("[data-bit]") ?? null;
  const home = q("[data-bit-home]");
  const endSlot = q("[data-bit-end]");
  const LAST = rows.length - 1;
  const motionOk = () => window.matchMedia("(prefers-reduced-motion: no-preference)").matches;

  let state: "intro" | "play" = "intro";
  let cur = -1;
  let playing = false; // auto-advance wanted
  let onScreen = true;
  let timer: number | undefined;
  let bx = 0, by = 0;

  // ---- Bit -------------------------------------------------------------------------------------------------
  const ended = () => state === "play" && cur === LAST && !playing;
  const bitH = () => hop?.offsetHeight || 60;
  const target = (): [number, number] | null => {
    const p = peel.getBoundingClientRect();
    const t = track.getBoundingClientRect();
    const h = bitH();
    let r: DOMRect;
    if (state === "intro") r = home.getBoundingClientRect();
    else if (ended() && !end.hidden) {
      r = endSlot.getBoundingClientRect();
      if (!r.width) {
        // Desktop: Bit stands in the gutter beside the closing line and its actions.
        const e = (end.querySelector(".peel-end-line") ?? end).getBoundingClientRect();
        return [t.left - p.left + 2, e.top - p.top + e.height / 2 - h / 2];
      }
    } else if (cur >= 0) {
      const row = rows[cur]!.getBoundingClientRect();
      return [t.left - p.left + 2, row.top - p.top + row.height / 2 - h / 2];
    } else return null;
    if (!r.width) return null;
    return [r.left - p.left + (r.width - h) / 2, r.top - p.top + (r.height - h) / 2];
  };
  const pose = (kind: "wave" | "point") => {
    if (!bitEl) return;
    bitEl.classList.toggle("bit-point", kind === "point");
    bitEl.classList.toggle("bit-wave", kind === "wave");
    bitEl.classList.remove("is-rested", "is-waving");
    if (kind === "wave" && motionOk()) {
      bitEl.classList.add("is-waving");
      window.setTimeout(() => { bitEl.classList.remove("is-waving"); bitEl.classList.add("is-rested"); }, 2200);
    }
  };
  const moveBit = (animate: boolean) => {
    if (!hop) return;
    const t = target();
    if (!t) return;
    const [x, y] = t;
    if (animate && motionOk() && (Math.abs(x - bx) > 1 || Math.abs(y - by) > 1)) {
      const lift = Math.min(by, y) - Math.round(bitH() * 0.6);
      hop.animate(
        [
          { transform: `translate(${bx}px, ${by}px) scale(1, 1)` },
          { transform: `translate(${bx}px, ${by + 2}px) scale(1.08, 0.9)`, offset: 0.12 },
          { transform: `translate(${(bx + x) / 2}px, ${lift}px) scale(0.95, 1.06)`, offset: 0.5 },
          { transform: `translate(${x}px, ${y + 2}px) scale(1.08, 0.9)`, offset: 0.88 },
          { transform: `translate(${x}px, ${y}px) scale(1, 1)` },
        ],
        { duration: HOP_MS, easing: "cubic-bezier(.3,.7,.4,1)" },
      );
    }
    bx = x; by = y;
    hop.style.setProperty("--bx", `${x}px`);
    hop.style.setProperty("--by", `${y}px`);
  };

  // ---- Card height (expand/collapse) around the middle (§0g.6) ---------------------------------------------------
  // Side by side, the card stays centred on the left column while it grows in both directions: the grid is pinned
  // (left column fixed where it was) and the card's top margin animates with its height. It may grow up into the
  // hero's top padding, never under the header; whatever doesn't fit above grows downward.
  const grid = peel.parentElement;
  const left = peel.previousElementSibling as HTMLElement | null;
  const hero = peel.closest<HTMLElement>("[data-hero]");
  const sideBySide = () => !!grid && !!left && getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length > 1;
  let restTop = 0; // the card's resting (collapsed) offset from the grid top
  const pin = () => {
    if (!grid || !left || !sideBySide() || grid.dataset.pinned) return;
    const g = grid.getBoundingClientRect().top;
    restTop = peel.getBoundingClientRect().top - g;
    grid.dataset.pinned = "1";
    grid.style.alignItems = "start";
    left.style.marginTop = `${left.getBoundingClientRect().top - g}px`;
    peel.style.marginTop = `${restTop}px`;
  };
  const unpin = () => {
    if (!grid || !left || !grid.dataset.pinned) return;
    delete grid.dataset.pinned;
    grid.style.alignItems = "";
    left.style.marginTop = "";
    peel.style.marginTop = "";
  };
  /** Top margin that centres a card of height h on the left column (clamped to the hero's top padding). */
  const centredTop = (h: number) => {
    if (!grid || !left || !grid.dataset.pinned) return 0;
    const g = grid.getBoundingClientRect().top;
    const l = left.getBoundingClientRect();
    const minTop = hero ? hero.getBoundingClientRect().top - g + 16 : 0;
    return Math.max(minTop, l.top - g + l.height / 2 - h / 2);
  };
  let heightTimer: number | undefined;
  const resize = (mutate: () => void, after?: () => void, collapsing = false) => {
    const h0 = peel.offsetHeight;
    const m0 = parseFloat(peel.style.marginTop) || 0;
    mutate();
    const h1 = peel.offsetHeight;
    const m1 = grid?.dataset.pinned ? (collapsing ? restTop : centredTop(h1)) : 0;
    window.clearTimeout(heightTimer);
    if (!motionOk() || Math.abs(h1 - h0) < 2) {
      if (grid?.dataset.pinned) peel.style.marginTop = `${m1}px`;
      after?.();
      return;
    }
    peel.style.overflow = "hidden";
    peel.style.height = `${h0}px`;
    peel.style.marginTop = `${m0}px`;
    void peel.offsetHeight;
    const ease = "cubic-bezier(.22,.8,.3,1)";
    peel.style.transition = `height ${EXPAND_MS}ms ${ease}, margin-top ${EXPAND_MS}ms ${ease}`;
    peel.style.height = `${h1}px`;
    if (grid?.dataset.pinned) peel.style.marginTop = `${m1}px`;
    heightTimer = window.setTimeout(() => {
      peel.style.height = peel.style.transition = peel.style.overflow = "";
      after?.();
    }, EXPAND_MS + 20);
  };

  // ---- Playback ----------------------------------------------------------------------------------------------
  const clear = () => { if (timer) window.clearTimeout(timer); timer = undefined; };
  const schedule = () => {
    clear();
    if (state !== "play" || !playing || !onScreen || document.hidden || cur >= LAST) return;
    timer = window.setTimeout(() => show(cur + 1), STEP_MS);
  };

  const render = () => {
    peel.dataset.state = state;
    peel.toggleAttribute("data-ended", ended());
    rows.forEach((r, i) => {
      r.classList.toggle("is-active", i === cur);
      r.querySelector<HTMLButtonElement>("[data-jump]")!.tabIndex = -1;
    });
    controls.hidden = state !== "play" || ended();
    end.hidden = !ended();
    prev.disabled = cur <= 0;
    next.disabled = cur >= LAST;
    pause.hidden = !motionOk();
    pause.dataset.paused = String(!playing);
    pause.setAttribute("aria-label", playing ? "Pause" : "Play");
    bar.style.width = cur < 0 ? "0" : `${((cur + 1) / rows.length) * 100}%`;
  };

  const announce = () => {
    const r = rows[cur];
    const on = state === "play" && r;
    status.textContent = on ? `Layer ${cur + 1} of ${rows.length}: ${r.dataset.label}. ${r.dataset.cap}` : "";
    count.textContent = on ? `Layer ${cur + 1} of ${rows.length}` : "";
    nowText.textContent = on ? `${r.dataset.label}: ${r.dataset.cap}` : "";
  };

  function show(k: number, animateBit = true) {
    const wasEnded = ended();
    cur = Math.max(0, Math.min(LAST, k));
    if (cur === LAST) playing = false; // stops on the 0s and 1s
    render();
    announce();
    if (animateBit) moveBit(true);
    if (ended() && !wasEnded) pose("wave");
    else if (!ended() && bitEl?.classList.contains("bit-wave")) pose("point");
    schedule();
  }

  const start = () => {
    pin();
    resize(() => {
      state = "play";
      playing = motionOk();
      rows.forEach((r) => r.classList.add("is-entering"));
      cur = -1;
      show(0, false);
    });
    pose("point");
    moveBit(true);
    window.setTimeout(() => rows.forEach((r) => r.classList.remove("is-entering")), 900);
    // If the opened card doesn't fit on screen, scroll once so the whole card is in view (or, if it's taller than
    // the viewport, its top and the active layer). Never while the user is mid-scroll elsewhere.
    window.setTimeout(() => {
      const r = peel.getBoundingClientRect();
      const header = document.querySelector("header.sticky")?.getBoundingClientRect().bottom ?? 0;
      const topRoom = r.top - header - 12;
      const over = r.bottom - window.innerHeight + 16;
      if (over > 0 || topRoom < 0) {
        const dy = topRoom < 0 ? topRoom : Math.min(over, topRoom);
        window.scrollBy({ top: dy, behavior: motionOk() ? "smooth" : "auto" });
      }
    }, motionOk() ? EXPAND_MS + 40 : 0);
  };

  const close = () => {
    clear();
    playing = false;
    resize(
      () => { state = "intro"; cur = -1; render(); announce(); },
      () => { unpin(); moveBit(false); },
      true,
    );
    moveBit(false);
    pose("wave");
    trigger.focus();
  };

  trigger.addEventListener("click", () => { start(); requestAnimationFrame(() => (motionOk() ? pause : next).focus()); });
  prev.addEventListener("click", () => show(cur - 1));
  next.addEventListener("click", () => show(cur + 1));
  pause.addEventListener("click", () => {
    playing = !playing;
    if (playing && cur >= LAST) cur = -1;
    if (playing) show(cur + 1); else { clear(); render(); }
  });
  replay.addEventListener("click", () => {
    playing = motionOk();
    cur = -1;
    show(0);
    requestAnimationFrame(() => (motionOk() ? pause : next).focus());
  });
  closeBtn.addEventListener("click", close);
  peel.querySelectorAll<HTMLButtonElement>("[data-jump]").forEach((b) =>
    b.addEventListener("click", () => { if (state === "play") show(Number(b.dataset.jump)); }),
  );
  peel.addEventListener("keydown", (e) => {
    if (state !== "play" || (e.target as HTMLElement).closest("a")) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); show(cur + 1); }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); show(cur - 1); }
    if (e.key === "Escape") { e.preventDefault(); close(); }
  });

  new IntersectionObserver(([e]) => { onScreen = !!e?.isIntersecting; if (onScreen) schedule(); else clear(); }, { threshold: 0.25 }).observe(peel);
  document.addEventListener("visibilitychange", () => (document.hidden ? clear() : schedule()));
  new ResizeObserver(() => { if (!peel.style.height) moveBit(false); }).observe(peel);
  render();
  moveBit(false);
}
