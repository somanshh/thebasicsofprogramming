/**
 * Published explainer slugs, in roadmap order. The feedback API accepts only these.
 * tests/unit/explainers.test.ts fails the build if this list drifts from src/content/explainers.
 */
export const EXPLAINER_SLUGS = [
  "what-is-programming",
  "how-0s-and-1s-become-everything",
  "how-the-internet-delivers-a-message",
  "what-is-a-database",
  "what-happens-when-you-click-a-button",
] as const;
export type ExplainerSlug = (typeof EXPLAINER_SLUGS)[number];
export const isExplainerSlug = (s: string): s is ExplainerSlug => (EXPLAINER_SLUGS as readonly string[]).includes(s);
