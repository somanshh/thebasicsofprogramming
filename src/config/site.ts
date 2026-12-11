/**
 * Single source of truth for site-wide links and flags.
 * Adding a social profile later = fill in one URL below. Empty strings are hidden everywhere.
 */
export const SITE = {
  name: "The Basics of Programming",
  shortName: "TBOP",
  domain: "thebasicsofprogramming.com",
  productionUrl: "https://thebasicsofprogramming.com",
  tagline: "Clear the basics. Nothing looks complex after that.",
  description:
    "Interactive explainers that take tech from a real-life analogy all the way down to the 0s and 1s, plus 1-on-1 mentorship on a sliding scale.",
  contactEmail: "learn@thebasicsofprogramming.com",
  locale: "en_IN",
  /** Platform → portfolio short link: 301 to PORTFOLIO_URL (https://somansh.pages.dev/). */
  portfolioUrl: "https://somansh.pages.dev/",
  founderPath: "/somansh",
  founderFallback: "/about#founder",
  founderName: "Somansh",
} as const;

export type SocialKey = "youtube" | "instagram" | "x" | "linkedin" | "github" | "facebook";

/** Platform header/footer show these (in this order) when non-empty. */
export const SOCIALS: Record<SocialKey, { label: string; url: string }> = {
  youtube: { label: "YouTube", url: "https://www.youtube.com/@thebasicsofprogramming" },
  instagram: { label: "Instagram", url: "https://www.instagram.com/thebasicsofprogramming" },
  x: { label: "X (Twitter)", url: "" },
  linkedin: { label: "LinkedIn", url: "https://www.linkedin.com/in/somanshh" },
  // GitHub: hidden by owner (SPEC §0d.4). Never shown on the platform, even if SOCIAL_GITHUB is set.
  github: { label: "GitHub", url: "" },
  facebook: { label: "Facebook", url: "" },
};

/** Keys never rendered, whatever their URL (owner's choice). */
const HIDDEN_SOCIALS: readonly SocialKey[] = ["github"]; // hidden by owner

export const activeSocials = (Object.keys(SOCIALS) as SocialKey[])
  .filter((k) => SOCIALS[k].url && !HIDDEN_SOCIALS.includes(k))
  .map((k) => ({ key: k, ...SOCIALS[k] }));

/** Feature flags: later releases switch these on (SPEC §0c). */
export const FEATURES = {
  booking: true, // R2: full booking (free demo, UPI, bank transfer). Replaced the R1 "Request a session" form.
  newsletter: true, // R3: double opt-in (§6.9)
  search: true, // R3: Pagefind ⌘K
  explainerFeedback: true, // R3: <WasThisClear>
  roadmap: true, // R3
  rss: true, // R3
} as const;

/** Reviews nav/section appear only at or above this many approved reviews. */
export const REVIEWS_THRESHOLD = 3;

export const NAV = [
  { href: "/learn", label: "Learn" },
  { href: "/mentorship", label: "Mentorship" },
  { href: "/about", label: "About" },
] as const;

/** Build-time environment (set by TBOP_ENV during `astro build`). */
export const BUILD_ENV = (import.meta.env.PUBLIC_TBOP_ENV ?? "local") as "local" | "staging" | "production";

/** Public Turnstile site key baked into prerendered pages. Production uses the real key; everything else the always-pass test key. */
export const TURNSTILE_SITE_KEY =
  BUILD_ENV === "production" ? "0x4AAAAAAGjAFDG1KopDZTNH" : "1x00000000000000000000AA";

/**
 * Cloudflare Web Analytics JS-snippet token (public by design; ships in every page). Production builds only, no cookies.
 * Empty until a manual (JS snippet) Web Analytics site exists for the domain: the zone's automatic-setup site
 * rejects snippet reports from Worker-served pages (CORS 404), and its auto-injection doesn't reach Worker HTML.
 * See NEEDS_HUMAN.md.
 */
const CF_BEACON_TOKEN_PRODUCTION = "";
export const CF_BEACON_TOKEN = BUILD_ENV === "production" ? CF_BEACON_TOKEN_PRODUCTION : "";

/** The flagship explainer: the hero's "Start with the full explainer" CTA points here. */
export const FLAGSHIP_PATH = "/learn/explainers/what-happens-when-you-click-a-button";
