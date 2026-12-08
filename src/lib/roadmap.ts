import { COMING_SOON, ROADMAP_LAYOUT } from "~/config/roadmap";

export interface RoadmapNode {
  id: string; title: string; href?: string; kicker: string; summary: string;
  prerequisites: string[]; soon: boolean; flagship: boolean; col: number; row: number;
}
interface ExplainerLike { slug: string; title: string; tenSeconds: string; order: number; readingMinutes: number; prerequisites: string[]; flagship?: boolean }

/** Published explainers + coming-soon topics, in reading order (published first by order, then soon). */
export function buildRoadmap(explainers: ExplainerLike[]): RoadmapNode[] {
  const pub = [...explainers].sort((a, b) => a.order - b.order);
  const live = new Set(pub.map((e) => e.slug));
  const soon = COMING_SOON.filter((s) => !live.has(s.id)).slice(0, 6);
  let spare = 0;
  const place = (id: string) => ROADMAP_LAYOUT[id] ?? { col: 3, row: spare++ };
  return [
    ...pub.map((e) => ({
      id: e.slug, title: e.title, href: `/learn/explainers/${e.slug}`, summary: e.tenSeconds,
      kicker: e.flagship ? `flagship · ${e.readingMinutes} min` : `explainer ${String(e.order).padStart(2, "0")} · ${e.readingMinutes} min`,
      prerequisites: e.prerequisites.filter((p) => live.has(p)), soon: false, flagship: !!e.flagship, ...place(e.slug),
    })),
    ...soon.map((s) => ({
      id: s.id, title: s.title, kicker: "coming soon", summary: s.note,
      prerequisites: s.prerequisites, soon: true, flagship: false, ...place(s.id),
    })),
  ];
}
