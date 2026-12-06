import type { APIRoute } from "astro";
import { handleAdminLogout } from "~/server/handlers";
export const prerender = false;
export const POST: APIRoute = ({ request }) => handleAdminLogout(request);
