/** Device-local continuity for "Take D.A.I.V.E. With You". Stores only the printed QR token, dealer and vehicle labels — never chat secrets or auth tokens. */
export type RecentVisit = { token: string; dealer: string; vehicle: string; at: number };
const KEY = "dealeriq.dave.recentVisits", INSTALLED = "dealeriq.dave.installed";
const TOKEN = /^[A-Za-z0-9_-]{6,128}$/;

export function parseVisits(raw: string | null): RecentVisit[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.token === "string" && TOKEN.test(x.token) && typeof x.dealer === "string" && typeof x.vehicle === "string" && typeof x.at === "number").slice(0, 10) : [];
  } catch { return []; }
}
export function readRecentVisits(): RecentVisit[] { try { return parseVisits(localStorage.getItem(KEY)); } catch { return []; } }
export function saveRecentVisit(v: Omit<RecentVisit, "at">) {
  if (!TOKEN.test(v.token)) return;
  try {
    const list = readRecentVisits().filter((x) => x.token !== v.token);
    list.unshift({ token: v.token, dealer: v.dealer.slice(0, 120), vehicle: v.vehicle.slice(0, 160), at: Date.now() });
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 10)));
  } catch { /* storage unavailable */ }
}
export function forgetRecentVisits() { try { localStorage.removeItem(KEY); } catch { /* */ } }
export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function markInstalled() { try { localStorage.setItem(INSTALLED, "1"); } catch { /* */ } }
export function knownInstalled() { try { return localStorage.getItem(INSTALLED) === "1"; } catch { return false; } }
export type Platform = "ios" | "android" | "desktop";
export function detectPlatform(ua: string, touch: number): Platform {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}
