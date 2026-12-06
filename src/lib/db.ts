import { drizzle } from "drizzle-orm/d1";
import { and, count, desc, eq } from "drizzle-orm";
import * as schema from "~/db/schema";
import { FORMAT_LABELS } from "./validation";

export type DB = ReturnType<typeof getDb>;
export const getDb = (d1: D1Database) => drizzle(d1, { schema });

export interface PublicReview {
  id: number;
  displayName: string;
  collegeOrCompany: string;
  courseAndYear: string | null;
  taughtFrom: string;
  taughtTo: string | null;
  topics: string[];
  format: string;
  formatLabel: string;
  rating: number;
  story: string;
  linkedinUrl: string | null;
  featured: boolean;
}

export function displayName(fullName: string, pref: "full" | "first_initial"): string {
  const parts = fullName.trim().split(/\s+/);
  if (pref === "full" || parts.length < 2) return parts.join(" ");
  return `${parts[0]} ${parts[parts.length - 1]![0]!.toUpperCase()}.`;
}

/** The ONLY shape that leaves the server for public pages: no email, no raw full name when hidden. */
export function toPublicReview(t: schema.Testimonial): PublicReview {
  let topics: string[] = [];
  try { topics = JSON.parse(t.topics) as string[]; } catch { topics = []; }
  return {
    id: t.id,
    displayName: displayName(t.fullName, t.displayPref),
    collegeOrCompany: t.collegeOrCompany,
    courseAndYear: t.courseAndYear,
    taughtFrom: t.taughtFrom,
    taughtTo: t.taughtTo,
    topics,
    format: t.format,
    formatLabel: FORMAT_LABELS[t.format],
    rating: t.rating,
    story: t.story,
    linkedinUrl: t.linkedinUrl,
    featured: t.featured === 1,
  };
}

export async function countApprovedReviews(db: DB): Promise<number> {
  const [row] = await db.select({ n: count() }).from(schema.testimonials).where(eq(schema.testimonials.status, "approved"));
  return row?.n ?? 0;
}

export async function getApprovedReviews(db: DB, limit = 200): Promise<PublicReview[]> {
  const rows = await db
    .select()
    .from(schema.testimonials)
    .where(eq(schema.testimonials.status, "approved"))
    .orderBy(desc(schema.testimonials.featured), desc(schema.testimonials.approvedAt), desc(schema.testimonials.id))
    .limit(limit);
  return rows.map(toPublicReview);
}

export async function getFeaturedReviews(db: DB, n = 3): Promise<PublicReview[]> {
  return (await getApprovedReviews(db, n));
}

export { and, count, desc, eq, schema };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function formatYyyymm(v: string | null): string {
  if (!v) return "ongoing";
  const [y, m] = v.split("-");
  return `${MONTHS[Number(m) - 1] ?? ""} ${y}`;
}
export function taughtRange(from: string, to: string | null): string {
  return `${formatYyyymm(from)} – ${to ? formatYyyymm(to) : "ongoing"}`;
}
