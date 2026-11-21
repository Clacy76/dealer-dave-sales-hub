/** Device-local continuity for "Take D.A.I.V.E. With You". Stores only the printed QR token, dealer and vehicle labels — never chat secrets or auth tokens. */
export type RecentVisit = { token: string; dealer: string; vehicle: string; at: number; kind?: 'vehicle'|'sign'; selected?: string; source?: 'website'|'qr' };
const KEY = "dealeriq.dave.recentVisits", INSTALLED = "dealeriq.dave.installed";
const TOKEN = /^(?:[A-Za-z0-9_-]{6,32})$/;

export function parseVisits(raw: string | null): RecentVisit[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    if(!Array.isArray(v))return [];
    return v.flatMap((x:unknown):RecentVisit[]=>{
      if(!x||typeof x!=='object')return [];
      const r=x as Record<string,unknown>;
      if(typeof r['token']!=='string'||!TOKEN.test(r['token'])||typeof r['dealer']!=='string'||typeof r['vehicle']!=='string'||typeof r['at']!=='number'||!Number.isFinite(r['at']))return [];
      return [{token:r['token'],dealer:r['dealer'].slice(0,120),vehicle:r['vehicle'].slice(0,160),at:r['at'],...(r['kind']==='sign'||r['kind']==='vehicle'?{kind:r['kind']}:{}),...(typeof r['selected']==='string'&&/^[a-f0-9]{16}$/.test(r['selected'])?{selected:r['selected']}:{}),...(r['source']==='website'||r['source']==='qr'?{source:r['source']}:{})}];
    }).slice(0,10);
  } catch { return []; }
}
export function readRecentVisits(): RecentVisit[] { try { return parseVisits(localStorage.getItem(KEY)); } catch { return []; } }
export function saveRecentVisit(v: Omit<RecentVisit, "at">) {
  if (!TOKEN.test(v.token)) return;
  try {
    const list = readRecentVisits().filter((x) => x.token !== v.token);
    const safe=parseVisits(JSON.stringify([{...v,at:Date.now()}]))[0];
    if(!safe)return;
    list.unshift(safe);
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
