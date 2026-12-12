import { gsap } from "gsap";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const nums = (s: string | undefined) => (s ?? "").split(/[\s,]+/).filter(Boolean).map(Number);

interface StepMeta { dot: [number, number] | null }

function setup(root: HTMLElement) {
  if (root.dataset.ready) return;
  root.dataset.ready = "1";
  const steps = JSON.parse(root.dataset.steps ?? "[]") as StepMeta[];
  const grid = root.querySelector<HTMLElement>("[data-sd-grid]")!;
  const items = [...root.querySelectorAll<HTMLElement>("[data-step-item]")];
  const dots = [...root.querySelectorAll<HTMLButtonElement>("[data-goto]")];
  const prev = root.querySelector<HTMLButtonElement>("[data-prev]")!;
  const next = root.querySelector<HTMLButtonElement>("[data-next]")!;
  const live = root.querySelector<HTMLElement>("[data-live]")!;
  const nextLabel = root.querySelector<HTMLElement>("[data-next-label]");
  const phone = window.matchMedia("(max-width: 767px)");
  const label = root.querySelector<HTMLElement>("[data-step-label]")!;
  const timeEl = root.querySelector<HTMLElement>("[data-time]");
  const timeBar = root.querySelector<HTMLElement>("[data-time-bar]");
  const scroller = root.querySelector<HTMLElement>("[data-sd-scroll]")!;
  const expandBtn = root.querySelector<HTMLButtonElement>("[data-expand]")!;
  const collapseBtn = root.querySelector<HTMLButtonElement>("[data-collapse]")!;
  const dialog = root.querySelector<HTMLDialogElement>("[data-sd-dialog]")!;
  const dialogBody = root.querySelector<HTMLElement>("[data-sd-dialog-body]")!;
  const svg = root.querySelector<SVGSVGElement>(".sd-svg svg");
  const dot = svg?.querySelector<SVGCircleElement>("[data-dot]") ?? null;
  const times = items.map((li) => li.querySelector(".sd-step-t")?.textContent?.replace(/^\s*·\s*/, "") ?? "");
  const n = items.length;

  root.classList.add("is-enhanced");
  root.querySelector<HTMLElement>("[data-controls]")!.hidden = false;
  expandBtn.hidden = false;

  // Phones: show the "swipe sideways" hint only when the stage really scrolls; make it keyboard-scrollable then.
  const fit = () => {
    const scrolls = scroller.scrollWidth > scroller.clientWidth + 2;
    root.dataset.fits = String(!scrolls);
    scroller.tabIndex = scrolls ? 0 : -1;
  };
  new ResizeObserver(fit).observe(scroller);

  let current = -1;
  function render(i: number, announce = true) {
    i = Math.max(0, Math.min(n - 1, i));
    if (i === current) return;
    const first = current === -1;
    current = i;
    const step = i + 1;
    const dur = reduced() || first ? 0 : 0.35;
    svg?.querySelectorAll<SVGElement>("[data-from],[data-only]").forEach((el) => {
      const from = Number(el.dataset.from ?? 1);
      const only = nums(el.dataset.only);
      const show = step >= from && (only.length === 0 || only.includes(step));
      gsap.to(el, { autoAlpha: show ? 1 : 0, duration: dur, ease: "power2.out", overwrite: "auto" });
    });
    svg?.querySelectorAll<SVGElement>("[data-at]").forEach((el) => el.classList.toggle("is-active", nums(el.dataset.at).includes(step)));
    const d = steps[i]?.dot;
    if (dot) {
      if (d) gsap.to(dot, { attr: { cx: d[0], cy: d[1] }, autoAlpha: 1, duration: reduced() || first ? 0 : 0.6, ease: "power3.inOut", overwrite: "auto" });
      else gsap.to(dot, { autoAlpha: 0, duration: dur });
    }
    items.forEach((li, k) => {
      li.classList.toggle("is-current", k === i);
      li.setAttribute("aria-hidden", String(k !== i));
    });
    dots.forEach((b, k) => b.setAttribute("aria-current", k === i ? "step" : "false"));
    prev.disabled = i === 0;
    // Loop back (§0f.3): on the last step Next becomes "Start over ↺" and jumps to step 1.
    const last = i === n - 1;
    next.toggleAttribute("data-again", last);
    next.setAttribute("aria-label", last ? "Start over from step 1" : "Next step");
    if (nextLabel) nextLabel.textContent = last ? "Start over" : "Next";
    label.textContent = `Step ${step} of ${n}`;
    if (timeEl && times[i]) timeEl.textContent = times[i]!;
    if (timeBar) timeBar.style.width = `${((i + 1) / n) * 100}%`;
    if (announce && !first) live.textContent = `Step ${step} of ${n}: ${items[i]!.querySelector("h3")?.textContent ?? ""}`;
  }

  const go = (i: number) => render(i);
  prev.addEventListener("click", () => go(current - 1));
  next.addEventListener("click", () => go(current === n - 1 ? 0 : current + 1));
  dots.forEach((b) => b.addEventListener("click", () => go(Number(b.dataset.goto))));

  // Expand: the same grid moves into a modal dialog (focus is trapped by showModal), keeping the current step.
  const expand = () => {
    if (dialog.open) return;
    dialogBody.appendChild(grid);
    dialog.showModal();
    collapseBtn.focus();
  };
  const collapse = () => { if (dialog.open) dialog.close(); };
  dialog.addEventListener("close", () => {
    root.insertBefore(grid, dialog);
    expandBtn.focus();
  });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) collapse(); });
  expandBtn.addEventListener("click", expand);
  collapseBtn.addEventListener("click", collapse);

  root.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("input,textarea,select") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(current + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(current - 1); }
    else if (e.key === "Home") { e.preventDefault(); go(0); }
    else if (e.key === "End") { e.preventDefault(); go(n - 1); }
    else if ((e.key === "f" || e.key === "F") && (dialog.open || !phone.matches)) { e.preventDefault(); dialog.open ? collapse() : expand(); }
  });
  root.tabIndex = root.tabIndex >= 0 ? root.tabIndex : 0;
  render(0, false);
  fit();
}

export function initStepDiagrams() {
  document.querySelectorAll<HTMLElement>("[data-step-diagram]").forEach(setup);
}
