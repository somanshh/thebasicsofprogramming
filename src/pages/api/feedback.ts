import type { APIRoute } from "astro";
import { handleFeedback } from "~/server/engagement";
export const prerender = false;
export const POST: APIRoute = ({ request, locals }) => handleFeedback(request, locals.runtime.env);
