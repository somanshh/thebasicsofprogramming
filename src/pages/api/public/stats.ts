import type { APIRoute } from "astro";
import { handleStats } from "~/server/handlers";
export const prerender = false;
export const GET: APIRoute = ({ locals }) => handleStats(locals.runtime.env);
