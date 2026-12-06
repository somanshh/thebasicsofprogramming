// Site shell behaviour: theme toggle, mobile menu, Reviews nav gating, "by Somansh" badge visibility.
const root = document.documentElement;

function setThemeLabel(btn: Element) {
  const dark = root.dataset.theme === "dark";
  btn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
}
document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
  setThemeLabel(btn);
  btn.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("tbop-theme", next); } catch { /* private mode */ }
    document.querySelectorAll("[data-theme-toggle]").forEach(setThemeLabel);
  });
});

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
