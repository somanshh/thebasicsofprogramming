// Home hero layer peel (§0e.1). States: "intro" (invitation + tabbed deck) → "play" (one layer at a time).
// All movement is transforms on fixed-size rows, so the panel never changes size (CLS 0).
export const STEP_MS = 1800;

export function initPeel(peel: HTMLElement) {
  const body = peel.querySelector<HTMLElement>("[data-peel-body]")!;
  const intro = peel.querySelector<HTMLElement>("[data-peel-intro]")!;
  const list = peel.querySelector<HTMLElement>("[data-peel-list]")!;
  const rows = [...peel.querySelectorAll<HTMLElement>("[data-row]")];
  const status = peel.querySelector<HTMLElement>("[data-peel-status]")!;
  const count = peel.querySelector<HTMLElement>("[data-peel-count]")!;
  const nowText = peel.querySelector<HTMLElement>("[data-peel-now-text]")!;
  const now = peel.querySelector<HTMLElement>("[data-peel-now]")!;
  const trigger = peel.querySelector<HTMLButtonElement>("[data-peel-trigger]")!;
  const hint = peel.querySelector<HTMLElement>("[data-peel-hint]")!;
  const controls = peel.querySelector<HTMLElement>("[data-peel-controls]")!;
  const end = peel.querySelector<HTMLElement>("[data-peel-end]")!;
  const prev = peel.querySelector<HTMLButtonElement>("[data-peel-prev]")!;
  const next = peel.querySelector<HTMLButtonElement>("[data-peel-next]")!;
  const pause = peel.querySelector<HTMLButtonElement>("[data-peel-pause]")!;
  const replay = peel.querySelector<HTMLButtonElement>("[data-peel-replay]")!;
  const bar = peel.querySelector<HTMLElement>("[data-peel-bar]")!;
  const bit = peel.querySelector<HTMLElement>("[data-peel-mascot]");
  const LAST = rows.length - 1;
  const motionOk = () => window.matchMedia("(prefers-reduced-motion: no-preference)").matches;

  let state: "intro" | "play" = "intro";
  let cur = -1;
  let playing = false; // auto-advance wanted
  let onScreen = true;
  let timer: number | undefined;

  // Deck layout: rows fold below the invitation, each peeking out by a "tab" that shows its name.
  const layoutDeck = () => {
    const introH = intro.offsetHeight;
    const lastH0 = rows[LAST]!.offsetHeight;
    // The body must hold the invitation + a deck with readable tabs; it never shrinks or grows between states.
    const natural = list.offsetTop + list.offsetHeight + (now.offsetHeight ? now.offsetHeight + 10 : 0);
    body.style.minHeight = `${Math.ceil(Math.max(natural, introH + 20 + lastH0 + LAST * 30))}px`;
    const avail = body.clientHeight - introH - 20;
    const lastH = rows[LAST]!.offsetHeight;
    const tab = Math.max(30, Math.min(48, (avail - lastH) / LAST));
    const deckH = lastH + LAST * tab;
    const top = introH + 20 + Math.max(0, (avail - deckH) / 2);
    const listTop = list.offsetTop;
    rows.forEach((r, i) => r.style.setProperty("--dy", `${top + i * tab - (listTop + r.offsetTop)}px`));
  };

  const placeBit = () => {
    if (!bit || cur < 0) return;
    const r = rows[cur]!;
    bit.style.setProperty("--bit-y", `${list.offsetTop + r.offsetTop + r.offsetHeight / 2 - 16}px`);
  };

  const clear = () => { if (timer) window.clearTimeout(timer); timer = undefined; };
  const schedule = () => {
    clear();
    if (state !== "play" || !playing || !onScreen || document.hidden || cur >= LAST) return;
    timer = window.setTimeout(() => show(cur + 1), STEP_MS);
  };

  const render = () => {
    peel.dataset.state = state;
    rows.forEach((r, i) => {
      r.classList.toggle("is-active", i === cur);
      r.querySelector<HTMLButtonElement>("[data-jump]")!.tabIndex = -1;
    });
    const ended = state === "play" && cur === LAST && !playing;
    hint.hidden = state !== "intro";
    controls.hidden = state !== "play" || ended;
    end.hidden = !ended;
    prev.disabled = cur <= 0;
    next.disabled = cur >= LAST;
    pause.hidden = !motionOk();
    pause.dataset.paused = String(!playing);
    pause.setAttribute("aria-label", playing ? "Pause" : "Play");
    bar.style.width = cur < 0 ? "0" : `${((cur + 1) / rows.length) * 100}%`;
    placeBit();
  };

  const announce = () => {
    const r = rows[cur];
    const on = state === "play" && r;
    status.textContent = on ? `Layer ${cur + 1} of ${rows.length}: ${r.dataset.label}. ${r.dataset.cap}` : "";
    count.textContent = on ? `Layer ${cur + 1} of ${rows.length}` : "";
    nowText.textContent = on ? `${r.dataset.label}: ${r.dataset.cap}` : "";
  };

  function show(k: number) {
    cur = Math.max(0, Math.min(LAST, k));
    if (cur === LAST) playing = false; // stops on the 0s and 1s
    render();
    announce();
    schedule();
  }

  const start = () => {
    state = "play";
    playing = motionOk();
    // Stagger the deck opening (rows travel back to their own places).
    rows.forEach((r, i) => r.style.setProperty("--d", String(i * 45)));
    show(0);
    setTimeout(() => rows.forEach((r) => r.style.setProperty("--d", "0")), 900);
  };

  trigger.addEventListener("click", () => { start(); requestAnimationFrame(() => (motionOk() ? pause : next).focus()); });
  prev.addEventListener("click", () => show(cur - 1));
  next.addEventListener("click", () => show(cur + 1));
  pause.addEventListener("click", () => {
    playing = !playing;
    if (playing && cur >= LAST) cur = -1;
    if (playing) show(cur + 1); else { clear(); render(); }
  });
  replay.addEventListener("click", () => { start(); requestAnimationFrame(() => pause.focus()); });
  peel.querySelectorAll<HTMLButtonElement>("[data-jump]").forEach((b) =>
    b.addEventListener("click", () => { if (state === "play") show(Number(b.dataset.jump)); }),
  );
  peel.addEventListener("keydown", (e) => {
    if (state !== "play" || (e.target as HTMLElement).closest("a")) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); show(cur + 1); }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); show(cur - 1); }
  });

  new IntersectionObserver(([e]) => { onScreen = !!e?.isIntersecting; if (onScreen) schedule(); else clear(); }, { threshold: 0.25 }).observe(peel);
  document.addEventListener("visibilitychange", () => (document.hidden ? clear() : schedule()));
  new ResizeObserver(() => { layoutDeck(); placeBit(); }).observe(body);
  layoutDeck();
  render();
}
