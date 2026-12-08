// ⌘K search dialog backed by Pagefind (/pagefind/pagefind.js, generated after build).
// The Pagefind bundle is imported on first open only. Results are a combobox listbox with ↑/↓/Enter.
interface PagefindResult { data: () => Promise<{ url: string; excerpt: string; meta: { title?: string } }> }
interface Pagefind { init?: () => Promise<void>; debouncedSearch: (q: string, o?: object, ms?: number) => Promise<{ results: PagefindResult[] } | null> }

const dialog = document.getElementById("search-dialog") as HTMLDialogElement | null;
if (dialog) {
  const input = dialog.querySelector<HTMLInputElement>("[data-search-input]")!;
  const list = dialog.querySelector<HTMLUListElement>("[data-search-results]")!;
  const status = dialog.querySelector<HTMLElement>("[data-search-status]")!;
  const hint = status.textContent ?? "";
  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
  document.querySelectorAll("[data-search-kbd]").forEach((k) => (k.textContent = isMac ? "⌘K" : "Ctrl K"));

  let pf: Promise<Pagefind> | null = null;
  const load = () =>
    (pf ??= import(/* @vite-ignore */ `${location.origin}/pagefind/pagefind.js`).then(async (m: Pagefind) => { await m.init?.(); return m; }));

  let active = -1;
  let opener: HTMLElement | null = null;
  const items = () => [...list.querySelectorAll<HTMLAnchorElement>("a[role=option]")];
  const select = (i: number) => {
    const all = items();
    if (!all.length) { active = -1; input.removeAttribute("aria-activedescendant"); return; }
    active = (i + all.length) % all.length;
    all.forEach((a, j) => a.setAttribute("aria-selected", String(j === active)));
    input.setAttribute("aria-activedescendant", all[active]!.id);
    all[active]!.scrollIntoView({ block: "nearest" });
  };
  const kicker = (url: string) =>
    url.startsWith("/learn/explainers/") ? "explainer" : url.startsWith("/learn") ? "learn" : (url.split("/")[1] || "home").replace(/-/g, " ");

  let seq = 0;
  async function run(q: string) {
    const mine = ++seq;
    if (!q.trim()) { list.replaceChildren(); status.textContent = hint; input.setAttribute("aria-expanded", "false"); select(-1); return; }
    let res;
    try { res = await (await load()).debouncedSearch(q, {}, 120); }
    catch { status.textContent = "Search isn't available right now. Try the Learn page instead."; return; }
    if (res === null || mine !== seq) return; // superseded by a newer keystroke
    const top = await Promise.all(res.results.slice(0, 8).map((r) => r.data()));
    if (mine !== seq) return;
    list.replaceChildren(...top.map((d, i) => {
      const li = document.createElement("li");
      li.setAttribute("role", "presentation");
      const url = d.url.replace(/\.html$/, "").replace(/\/index$/, "/");
      const a = document.createElement("a");
      a.href = url; a.id = `search-opt-${i}`; a.setAttribute("role", "option"); a.setAttribute("aria-selected", "false");
      const k = document.createElement("span"); k.className = "r-kicker"; k.textContent = kicker(url);
      const t = document.createElement("span"); t.className = "r-title"; t.textContent = d.meta.title ?? url;
      const e = document.createElement("span"); e.className = "r-excerpt";
      // Pagefind excerpts are plain text from our own pages with <mark> around matches; keep only those tags.
      e.innerHTML = d.excerpt.replace(/<(?!\/?mark>)[^>]*>/g, "");
      a.appendChild(k); a.appendChild(t); a.appendChild(e);
      li.appendChild(a);
      return li;
    }));
    input.setAttribute("aria-expanded", String(top.length > 0));
    status.textContent = top.length ? `${res.results.length} result${res.results.length === 1 ? "" : "s"}` : `No results for “${q}”. Try a simpler word.`;
    select(top.length ? 0 : -1);
  }

  const open = () => {
    if (dialog.open) return;
    opener = document.activeElement as HTMLElement | null;
    document.querySelector<HTMLDialogElement>("#mobile-menu[open]")?.close();
    dialog.showModal();
    input.focus();
    input.select();
    void load().catch(() => {});
  };
  dialog.addEventListener("close", () => opener?.focus?.());
  document.querySelectorAll("[data-search-open]").forEach((b) => b.addEventListener("click", open));
  dialog.querySelector("[data-search-close]")?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.querySelector("[data-search-form]")?.addEventListener("submit", (e) => { e.preventDefault(); items()[active]?.click(); });
  input.addEventListener("input", () => void run(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); select(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); select(active - 1); }
    else if (e.key === "Escape") { e.preventDefault(); dialog.close(); } // a search input would otherwise only clear itself
  });
  document.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); dialog.open ? dialog.close() : open(); }
    else if (e.key === "/" && !typing && !dialog.open) { e.preventDefault(); open(); }
  });
}
