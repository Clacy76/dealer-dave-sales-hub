// Per-user, per-device open/closed state for dashboard panels. Pure helpers are unit-tested.
export type PanelPrefs = Record<string, boolean>;
export const prefsKey = (userId: string) => `dq:panels:v1:${userId}`;
export function readPrefs(raw: string | null): PanelPrefs {
  try { const v = raw ? JSON.parse(raw) : {}; return v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, b]) => typeof b === "boolean")) as PanelPrefs : {}; } catch { return {}; }
}
/** Urgent panels (e.g. waiting handoffs) always render open so alerts can't be hidden. */
export function isOpen(prefs: PanelPrefs, id: string, defaultOpen: boolean, urgent = false) { return urgent || (prefs[id] ?? defaultOpen); }
