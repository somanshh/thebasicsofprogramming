import type { APIRoute } from "astro";
import { handleContact } from "~/server/handlers";
export const prerender = false;
export const POST: APIRoute = ({ request, locals }) => handleContact(request, locals.runtime.env, locals.runtime.ctx);
