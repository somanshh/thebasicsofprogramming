import type { APIRoute } from "astro";
import { handleSubmitPayment } from "~/server/bookings";
export const prerender = false;
export const POST: APIRoute = ({ request, locals }) => handleSubmitPayment(request, locals.runtime.env, locals.runtime.ctx);
