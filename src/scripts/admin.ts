// Admin actions: POST to the JSON endpoint named on the button, then refresh the page.
async function post(url: string, method = "POST") {
  const res = await fetch(url, { method, headers: { accept: "application/json" } });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(body.error?.message ?? `Request failed (${res.status})`);
  }
}

document.querySelector("[data-logout]")?.addEventListener("click", async () => {
  await post("/api/admin/logout").catch(() => undefined);
  location.href = "/admin/login";
});

document.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
  if (!btn) return;
  btn.disabled = true;
  try {
    await post(btn.dataset.act!, btn.dataset.method ?? "POST");
    location.reload();
  } catch (err) {
    btn.disabled = false;
    const status = document.querySelector<HTMLElement>("[data-admin-status]");
    if (status) status.textContent = (err as Error).message;
  }
});
