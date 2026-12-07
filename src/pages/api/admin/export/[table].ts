import type { APIRoute } from "astro";
import { handleExport } from "~/server/engagement";
export const prerender = false;
// GET /api/admin/export/<table>.csv (the admin guard in middleware requires a session).
export const GET: APIRoute = ({ params, locals, url }) => handleExport(locals.runtime.env, params.table, url);
