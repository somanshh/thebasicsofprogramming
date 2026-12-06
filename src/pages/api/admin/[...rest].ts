import type { APIRoute } from "astro";
import { apiError } from "~/lib/http";
export const prerender = false;
// Catch-all so the admin guard in middleware runs for every /api/admin/* path:
// without a session the guard answers 401; with one, unknown endpoints are a JSON 404.
export const ALL: APIRoute = () => apiError(404, "not_found", "No such admin endpoint.");
