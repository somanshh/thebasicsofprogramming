import type { APIRoute } from "astro";
import { handleModeration } from "~/server/handlers";
export const prerender = false;
export const POST: APIRoute = ({ params, locals }) => handleModeration(locals.runtime.env, params.id, params.action);
