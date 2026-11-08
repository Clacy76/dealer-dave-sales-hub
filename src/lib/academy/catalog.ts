// Index of real DealerIQ Academy courses (titles + deep links only). Academy remains the source of truth for
// lesson content, quizzes, progress and certificates; regenerate this file from Academy's module registry.
import data from "./catalog.json";

export type AcademyModule = { id: string; title: string; blurb: string; lessons: string[] };
export const ACADEMY_SOURCE = data.source;
export const ACADEMY_BASE = data.base;
export const academyModules: AcademyModule[] = data.modules;

export const academyUrl = (moduleId: string) => `${ACADEMY_BASE}/academy/${encodeURIComponent(moduleId)}`;

/** Simple word-match search over course and lesson titles. */
export function searchAcademy(query: string, list: AcademyModule[] = academyModules): AcademyModule[] {
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  if (!words.length) return list;
  return list
    .map((m) => {
      const hay = `${m.title} ${m.blurb} ${m.lessons.join(" ")}`.toLowerCase();
      return { m, score: words.filter((w) => hay.includes(w)).length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.m);
}

/** Keeps only suggestions that name a real Academy course; anything else is dropped. */
export function keepRealLessons<T extends { id: string }>(items: T[], list: AcademyModule[] = academyModules): T[] {
  const ids = new Set(list.map((m) => m.id));
  const seen = new Set<string>();
  return items.filter((i) => ids.has(i.id) && !seen.has(i.id) && seen.add(i.id));
}
