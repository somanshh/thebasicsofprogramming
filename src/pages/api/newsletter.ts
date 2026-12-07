import type { APIRoute } from "astro";
import { handleNewsletter } from "~/server/engagement";
export const prerender = false;
export const POST: APIRoute = ({ request, locals }) => handleNewsletter(request, locals.runtime.env, locals.runtime.ctx);
