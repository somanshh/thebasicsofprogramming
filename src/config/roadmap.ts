/**
 * The learning roadmap. Published explainers come from the content collection (their `prerequisites`
 * draw the arrows); topics below are shown dimmed as "Coming soon" (max 6, §0c). Positions are grid
 * cells: col = depth in the path, row = vertical slot.
 */
export interface SoonTopic { id: string; title: string; note: string; prerequisites: string[] }

export const COMING_SOON: SoonTopic[] = [
  { id: "what-is-an-algorithm", title: "What is an algorithm?", note: "Step-by-step recipes for solving problems, and why some are much faster than others.", prerequisites: ["what-is-programming"] },
  { id: "what-is-an-api", title: "What is an API?", note: "How one program asks another for something, like an app asking a [[server|server]] for your messages.", prerequisites: ["how-the-internet-delivers-a-message", "what-is-a-database"] },
  { id: "how-passwords-are-kept-safe", title: "How passwords are kept safe", note: "[[hashing|Hashing]], [[salt|salts]] and why a site should never be able to tell you your own password.", prerequisites: ["how-0s-and-1s-become-everything", "what-is-a-database"] },
  { id: "what-is-the-cloud", title: "What is “the cloud”?", note: "Someone else's computers, rented by the minute, and what that changes for apps.", prerequisites: ["how-the-internet-delivers-a-message"] },
];

/** Grid placement per node id. Unlisted published explainers are placed after these automatically. */
export const ROADMAP_LAYOUT: Record<string, { col: number; row: number }> = {
  "what-is-programming": { col: 0, row: 1.5 },
  "how-0s-and-1s-become-everything": { col: 1, row: 0 },
  "how-the-internet-delivers-a-message": { col: 1, row: 1 },
  "what-is-a-database": { col: 1, row: 2 },
  "what-is-an-algorithm": { col: 1, row: 3 },
  "what-happens-when-you-click-a-button": { col: 2, row: 0 },
  "what-is-an-api": { col: 2, row: 1 },
  "how-passwords-are-kept-safe": { col: 2, row: 2 },
  "what-is-the-cloud": { col: 2, row: 3 },
};
