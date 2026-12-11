// Site shell behaviour: theme toggle, mobile menu, Reviews nav gating, "by Somansh" badge visibility.
import { THEME_STORAGE_KEY, parsePref, resolveTheme, type ThemePref } from "~/lib/theme";

const root = document.documentElement;

// Theme: Auto (clock) · Light · Dark. See src/lib/theme.ts and SPEC §0d.1.
const THEME_COLORS = { light: "#F3F1EC", dark: "#18191D" } as const;
function currentPref(): ThemePref {
  try { return parsePref(localStorage.getItem(THEME_STORAGE_KEY)); } catch { return "auto"; }
}
function applyTheme(pref: ThemePref = currentPref()) {
  const theme = resolveTheme(pref);
  root.dataset.themePref = pref;
  if (root.dataset.theme !== theme) root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[theme]);
  document.querySelectorAll<HTMLButtonElement>("[data-theme-choice]").forEach((b) => {
    const on = b.dataset.themeChoice === pref;
    b.setAttribute("aria-checked", String(on));
    if (b.getAttribute("role") === "radio") b.tabIndex = on ? 0 : -1;
  });
  const label = pref === "auto" ? "Auto" : pref === "light" ? "Light" : "Dark";
  document.querySelectorAll<HTMLButtonElement>("[data-theme-menu-btn]").forEach((b) => b.setAttribute("aria-label", `Colour theme: ${label}`));
}
function choose(pref: ThemePref) {
  try {
    if (pref === "auto") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch { /* private mode: still applies for this page */ }
  applyTheme(pref);
}
document.querySelectorAll<HTMLElement>("[data-theme-switch]").forEach((group) => {
  const buttons = [...group.querySelectorAll<HTMLButtonElement>("[data-theme-choice]")];
  buttons.forEach((b, i) => {
    b.addEventListener("click", () => choose(parsePref(b.dataset.themeChoice)));
    b.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = buttons[(i + step + buttons.length) % buttons.length]!;
      choose(parsePref(next.dataset.themeChoice));
      next.focus();
    });
  });
});
// Header theme menu (§0e.3): icon button → Auto · Light · Dark (menuitemradio).
document.querySelectorAll<HTMLElement>("[data-theme-menu]").forEach((wrap) => {
  const btn = wrap.querySelector<HTMLButtonElement>("[data-theme-menu-btn]")!;
  const pop = wrap.querySelector<HTMLElement>("[data-theme-menu-list]")!;
  const items = [...pop.querySelectorAll<HTMLButtonElement>("[data-theme-choice]")];
  const open = () => {
    pop.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    (items.find((i) => i.getAttribute("aria-checked") === "true") ?? items[0]!).focus();
  };
  const close = (refocus = true) => {
    if (pop.hidden) return;
    pop.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (refocus) btn.focus();
  };
  btn.addEventListener("click", () => (pop.hidden ? open() : close()));
  btn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(); } });
  items.forEach((it, i) => {
    it.addEventListener("click", () => { choose(parsePref(it.dataset.themeChoice)); close(); });
    it.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (step) { e.preventDefault(); items[(i + step + items.length) % items.length]!.focus(); }
      else if (e.key === "Home") { e.preventDefault(); items[0]!.focus(); }
      else if (e.key === "End") { e.preventDefault(); items[items.length - 1]!.focus(); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "Tab") close(false);
    });
  });
  document.addEventListener("click", (e) => { if (!wrap.contains(e.target as Node)) close(false); });
});
applyTheme();
// Auto mode switches live at 09:00 / 19:00 without a reload.
document.addEventListener("visibilitychange", () => { if (!document.hidden) applyTheme(); });
setInterval(() => applyTheme(), 5 * 60 * 1000);
window.addEventListener("storage", (e) => { if (e.key === THEME_STORAGE_KEY) applyTheme(); });

const menu = document.getElementById("mobile-menu") as HTMLDialogElement | null;
const menuOpener = document.querySelector<HTMLButtonElement>("[data-menu-open]");
if (menu && menuOpener) {
  menuOpener.addEventListener("click", () => menu.showModal());
  menu.querySelector("[data-menu-close]")?.addEventListener("click", () => menu.close());
  menu.addEventListener("click", (e) => { if (e.target === menu) menu.close(); });
  menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => menu.close()));
  menu.addEventListener("close", () => menuOpener.focus());
}

// Reviews link on prerendered pages: reveal only when ≥ threshold approved reviews exist.
const auto = document.querySelectorAll<HTMLElement>('[data-reviews-nav="auto"]');
if (auto.length) {
  fetch("/api/public/stats", { headers: { accept: "application/json" } })
    .then((r) => (r.ok ? r.json() : null))
    .then((raw: unknown) => {
      const d = raw as { approvedReviews?: number; threshold?: number } | null;
      if (d && typeof d.approvedReviews === "number" && d.approvedReviews >= (d.threshold ?? 3)) {
        auto.forEach((el) => (el.hidden = false));
      }
    })
    .catch(() => {});
}

// "by Somansh" badge hides when it would overlap the footer.
const badge = document.querySelector<HTMLElement>("[data-by-badge]");
const footer = document.querySelector("[data-site-footer]");
if (badge && footer && "IntersectionObserver" in window) {
  new IntersectionObserver((entries) => {
    for (const e of entries) badge.dataset.hidden = String(e.isIntersecting);
  }).observe(footer);
}
