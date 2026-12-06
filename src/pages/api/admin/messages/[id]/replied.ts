import type { APIRoute } from "astro";
import { handleMarkReplied } from "~/server/handlers";
export const prerender = false;
export const POST: APIRoute = ({ params, locals }) => handleMarkReplied(locals.runtime.env, params.id, true);
export const DELETE: APIRoute = ({ params, locals }) => handleMarkReplied(locals.runtime.env, params.id, false);
