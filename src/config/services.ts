/**
 * Mentorship services: all copy and prices live here.
 * Prices are in whole rupees. Default prices are flagged for review in the final reports.
 */
export type ServiceSlug = "free-demo" | "one-on-one" | "four-session-pack" | "group-session" | "workshop";
/** Tiers a student can choose for paid services. `free_demo` is implied by the free-demo service (§0d.5). */
export type Tier = "standard" | "sliding" | "free_seat";
export type BookingTier = Tier | "free_demo";

export interface Service {
  slug: ServiceSlug;
  title: string;
  short: string;
  priceInr: number | null; // null = quote
  unit: string;
  duration: string;
  bullets: string[];
  bookable: boolean; // false → inquiry only (no tiers)
  /** The free first-timer demo: no tiers, no payment step, one per person. */
  demo?: boolean;
}

export const SERVICES: Service[] = [
  {
    slug: "free-demo",
    title: "Free 30-minute demo",
    short: "Your first session is a free 30-minute demo. No payment, no card, and no obligation to continue.",
    priceInr: 0,
    unit: "first session",
    duration: "30 min",
    bullets: [
      "See how I teach before you decide anything",
      "Bring one topic or question",
      "One free demo per person",
    ],
    bookable: true,
    demo: true,
  },
  {
    slug: "one-on-one",
    title: "1:1 Session",
    short: "60 minutes, live, just you. Bring any topic and we'll take it apart until it clicks.",
    priceInr: 699,
    unit: "per session",
    duration: "60 min",
    bullets: [
      "Live on Google Meet or Zoom, with screen-share",
      "Python, C++, Java, DSA, UNIX, web basics",
      "Notes and next steps after the call",
    ],
    bookable: true,
  },
  {
    slug: "four-session-pack",
    title: "4-Session Pack",
    short: "Four 60-minute sessions with a structured plan built around your goal.",
    priceInr: 2499,
    unit: "for 4 sessions",
    duration: "4 × 60 min",
    bullets: [
      "A written plan for your goal (exam, interview, project)",
      "Practice between sessions, reviewed together",
      "Best value per session",
    ],
    bookable: true,
  },
  {
    slug: "group-session",
    title: "Small Group Session",
    short: "90 minutes with up to 6 people. Learn together, ask anything.",
    priceInr: 299,
    unit: "per person",
    duration: "90 min · max 6",
    bullets: ["Great for friends or classmates", "Same basics-first method", "Lowest price per person"],
    bookable: true,
  },
  {
    slug: "workshop",
    title: "College / School Workshop",
    short: "A hands-on session for your class, club or college, shaped around your syllabus.",
    priceInr: null,
    unit: "quote",
    duration: "flexible",
    bullets: ["Online or in Bengaluru", "From first programs to DSA", "Tell us your audience and we'll plan it"],
    bookable: false,
  },
];

/** Sliding-scale minimum: 20% of the standard price, rounded up to the rupee. */
export const SLIDING_MIN_FRACTION = 0.2;
export const slidingMinimum = (priceInr: number) => Math.ceil(priceInr * SLIDING_MIN_FRACTION);

export const TIERS: { value: Tier; label: string; help: string }[] = [
  { value: "standard", label: "Standard", help: "The listed price." },
  { value: "sliding", label: "Sliding scale", help: "Pay what you can, from 20% of the listed price." },
  { value: "free_seat", label: "Request a free seat", help: "Tell me a little about your situation." },
];

export const getService = (slug: string) => SERVICES.find((s) => s.slug === slug);
/** Services that go through /mentorship/book/[service]. */
export const BOOKABLE = SERVICES.filter((s) => s.bookable);
export const PAID_SERVICES = SERVICES.filter((s) => s.bookable && !s.demo);

export const formatInr = (n: number) => (n === 0 ? "Free" : "₹" + n.toLocaleString("en-IN"));
