import { REVIEWS_THRESHOLD } from "~/config/site";

export const showReviews = (approved: number, threshold = REVIEWS_THRESHOLD) => approved >= threshold;
