import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { isSport, type Sport } from "./rules";

type Choice = { s: Sport; at: number };
const key = (userId: string) => `diq-league-sport:${userId}`;
function readDevice(userId: string, dealershipId: string): Choice | null {
  try {
    const v = (JSON.parse(localStorage.getItem(key(userId)) ?? "{}") as Record<string, Partial<Choice> | undefined>)[dealershipId];
    return v && isSport(v.s) && typeof v.at === "number" ? { s: v.s, at: v.at } : null;
  } catch { return null; }
}
function writeDevice(userId: string, dealershipId: string, c: Choice) {
  try { const all = JSON.parse(localStorage.getItem(key(userId)) ?? "{}") as Record<string, Choice>; localStorage.setItem(key(userId), JSON.stringify({ ...all, [dealershipId]: c })); } catch { /* this visit only */ }
}

/**
 * The signed-in person's league look for one dealership. Presentation only: it never touches league data.
 * The choice is written to this device at once and to the account with the other display preferences. The
 * newest choice wins, so a reload right after switching keeps it, and it is re-sent if the account save was cut off.
 */
export function useLeagueSport(dealershipId: string): { sport: Sport; setSport: (s: Sport) => void } {
  const { prefs, update } = usePrefs();
  const userId = useAuth().user?.id ?? "signed-out";
  const [, bump] = useState(0);
  const device = readDevice(userId, dealershipId);
  const saved = prefs.leagueSport?.[dealershipId];
  const savedAt = prefs.leagueSportAt?.[dealershipId] ?? 0;
  const useDevice = device !== null && (device.at >= savedAt || !isSport(saved));
  const sport: Sport = useDevice ? device.s : isSport(saved) ? saved : "baseball";
  const push = (c: Choice) => update((cur) => ({ ...cur, leagueSport: { ...cur.leagueSport, [dealershipId]: c.s }, leagueSportAt: { ...cur.leagueSportAt, [dealershipId]: c.at } }));
  // Re-send only once the saved preferences have loaded (so nothing else is overwritten), and at most once per choice.
  const loaded = Object.keys(prefs).length > 0;
  const stale = loaded && useDevice && (saved !== device.s || savedAt < device.at) ? device : null;
  const sent = useRef(0);
  useEffect(() => { if (stale && sent.current !== stale.at) { sent.current = stale.at; push(stale); } }, [stale?.s, stale?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return { sport, setSport: (s) => { const c = { s, at: Date.now() }; writeDevice(userId, dealershipId, c); sent.current = c.at; push(c); bump((n) => n + 1); } };
}
