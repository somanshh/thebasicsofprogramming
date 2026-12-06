import type { APIRoute } from "astro";
import { handleMentorshipRequest } from "~/server/handlers";
export const prerender = false;
export const POST: APIRoute = ({ request, locals }) => handleMentorshipRequest(request, locals.runtime.env, locals.runtime.ctx);
