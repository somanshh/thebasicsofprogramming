import { gsap } from "gsap";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const nums = (s: string | undefined) => (s ?? "").split(/[\s,]+/).filter(Boolean).map(Number);

interface StepMeta { dot: [number, number] | null }

function setup(root: HTMLElement) {
  if (root.dataset.ready) return;
  root.dataset.ready = "1";
  const steps = JSON.parse(root.dataset.steps ?? "[]") as StepMeta[];
  const items = [...root.querySelectorAll<HTMLElement>("[data-step-item]")];
  const dots = [...root.querySelectorAll<HTMLButtonElement>("[data-goto]")];
  const prev = root.querySelector<HTMLButtonElement>("[data-prev]")!;
  const next = root.querySelector<HTMLButtonElement>("[data-next]")!;
  const live = root.querySelector<HTMLElement>("[data-live]")!;
  const timeEl = root.querySelector<HTMLElement>("[data-time]");
  const timeBar = root.querySelector<HTMLElement>("[data-time-bar]");
  const svg = root.querySelector("svg");
  const dot = svg?.querySelector<SVGCircleElement>("[data-dot]") ?? null;
  const times = items.map((li) => li.querySelector(".text-subtle")?.textContent?.replace(/^\s*·\s*/, "") ?? "");
  const n = items.length;
  const scrollMode = root.dataset.mode === "scroll" && !reduced() && window.matchMedia("(min-width: 1024px)").matches;

  root.classList.add("is-enhanced");
  if (scrollMode) root.classList.add("is-scroll");
  root.querySelector<HTMLElement>("[data-controls]")!.hidden = false;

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
    items.forEach((li, k) => li.classList.toggle("is-current", k === i));
    dots.forEach((b, k) => { b.setAttribute("aria-selected", String(k === i)); b.tabIndex = k === i ? 0 : -1; });
    prev.disabled = i === 0;
    next.disabled = i === n - 1;
    if (timeEl && times[i]) timeEl.textContent = times[i]!;
    if (timeBar) timeBar.style.width = `${((i + 1) / n) * 100}%`;
    if (announce && !first) live.textContent = `Step ${step} of ${n}: ${items[i]!.querySelector("h3")?.textContent ?? ""}`;
  }

  prev.addEventListener("click", () => go(current - 1));
  next.addEventListener("click", () => go(current + 1));
  dots.forEach((b) => b.addEventListener("click", () => go(Number(b.dataset.goto))));
  function go(i: number) {
    render(i);
    if (scrollMode) items[current]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  root.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("input,textarea,select")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(current + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(current - 1); }
  });
  root.tabIndex = root.tabIndex >= 0 ? root.tabIndex : 0;

  if (scrollMode) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) render(items.indexOf(en.target as HTMLElement));
    }, { rootMargin: "-45% 0px -45% 0px" });
    items.forEach((li) => io.observe(li));
  }
  render(0, false);
}

export function initStepDiagrams() {
  document.querySelectorAll<HTMLElement>("[data-step-diagram]").forEach(setup);
}
