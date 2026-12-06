import type { APIRoute } from "astro";
import { handleTestimonial } from "~/server/handlers";
export const prerender = false;
export const POST: APIRoute = ({ request, locals }) => handleTestimonial(request, locals.runtime.env, locals.runtime.ctx);
