// Admin actions: POST to the JSON endpoint named on the button, then refresh the page.
// Optional: data-confirm="question" (native confirm dialog), data-body='{"k":v}' (JSON body),
// data-with="#input-id" (adds that input's value as scheduledFor).
async function post(url: string, method = "POST", body?: Record<string, unknown>) {
  const res = await fetch(url, {
    method,
    headers: { accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(data.error?.message ?? `Request failed (${res.status})`);
  }
}

document.querySelector("[data-logout]")?.addEventListener("click", async () => {
  await post("/api/admin/logout").catch(() => undefined);
  location.href = "/admin/login";
});

document.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
  if (!btn) return;
  if (btn.dataset.confirm && !window.confirm(btn.dataset.confirm)) return;
  const body: Record<string, unknown> = btn.dataset.body ? JSON.parse(btn.dataset.body) : {};
  if (btn.dataset.with) {
    const v = document.querySelector<HTMLInputElement>(btn.dataset.with)?.value.trim();
    if (v) body.scheduledFor = v;
  }
  btn.disabled = true;
  const status = document.querySelector<HTMLElement>("[data-admin-status]");
  try {
    await post(btn.dataset.act!, btn.dataset.method ?? "POST", Object.keys(body).length ? body : undefined);
    location.reload();
  } catch (err) {
    btn.disabled = false;
    if (status) status.textContent = (err as Error).message;
  }
});
