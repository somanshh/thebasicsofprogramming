import type { APIRoute } from "astro";
import { handleAdminLogin } from "~/server/handlers";
export const prerender = false;
export const POST: APIRoute = ({ request, locals }) => handleAdminLogin(request, locals.runtime.env);
