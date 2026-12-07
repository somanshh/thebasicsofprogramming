import type { APIRoute } from "astro";
import { handleCreateBooking } from "~/server/bookings";
export const prerender = false;
export const POST: APIRoute = ({ request, locals }) => handleCreateBooking(request, locals.runtime.env, locals.runtime.ctx);
