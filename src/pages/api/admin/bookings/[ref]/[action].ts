import type { APIRoute } from "astro";
import { handleBookingAction } from "~/server/bookings";
export const prerender = false;
export const POST: APIRoute = ({ request, params, locals }) => handleBookingAction(request, locals.runtime.env, params.ref, params.action);
