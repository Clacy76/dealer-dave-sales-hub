import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { lotGuestOpen, lotGuestOptOut, lotGuestPing, lotGuestTrack } from "@/lib/traffic/traffic.functions";
import { DEFAULT_POLICY, type GuestPolicy, type GuestSource } from "@/lib/traffic/traffic";
import { GUEST_COPY, type GuestLang } from "@/lib/traffic/guest-copy";
import { PUBLIC_CHAT_LANGUAGE_KEY } from "@/lib/dave/public-chat-language";

const OPT = "dealeriq.lot.optout", VISIT = "dealeriq.lot.visit", BROWSER = "dealeriq.lot.browser";
const hex = /^[a-f0-9]{64}$/;
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage unavailable: the visit is simply counted as new */ } };
/** Random first-party codes this store issued earlier, kept per store with their own expiry. Never a fingerprint. */
function browserToken(dealer: string): string | null {
  try { const all = JSON.parse(read(BROWSER) ?? "{}") as Record<string, { t?: string; exp?: number }>; const e = all[dealer]; return e?.t && hex.test(e.t) && (e.exp ?? 0) > Date.now() ? e.t : null; } catch { return null; }
}
function rememberBrowser(dealer: string, t: string, days: number) {
  try { const all = JSON.parse(read(BROWSER) ?? "{}") as Record<string, { t: string; exp: number }>; all[dealer] = { t, exp: Date.now() + days * 86400000 }; write(BROWSER, JSON.stringify(all)); } catch { /* optional */ }
}

type TrackKind = "gate_shown" | "keep_browsing" | "save_started" | "salesperson_request";
type Visit = { source: GuestSource; token: string; dealer: string; policy: GuestPolicy; session: () => string | null; ensureSession: () => Promise<string | null>; track: (kind: TrackKind) => void };
const Ctx = createContext<Visit | null>(null);
export const useGuestVisit = () => useContext(Ctx);

/**
 * Counts one QR opening for the store that owns this link and keeps the visit alive while the page is in view.
 * `trackOnly` pages keep their existing chat rules untouched. Nothing is sent when the visitor has opted out.
 */
export function GuestVisit({ source, token, dealer, policy = DEFAULT_POLICY, bottomBar = false, children }: { source: GuestSource; token: string; dealer: string; policy?: GuestPolicy; /** The page has a fixed bar at the bottom; keep the notice clear of it. */ bottomBar?: boolean; children: ReactNode }) {
  const open = useServerFn(lotGuestOpen), ping = useServerFn(lotGuestPing), trackFn = useServerFn(lotGuestTrack), optOutFn = useServerFn(lotGuestOptOut);
  const session = useRef<string | null>(null), opening = useRef<Promise<string | null> | null>(null);
  const [live, setLive] = useState<GuestPolicy>(policy), [opted, setOpted] = useState<boolean | null>(null), [lang, setLang] = useState<GuestLang>("en");

  const start = useCallback((force: boolean) => {
    if (opening.current) return opening.current;
    const off = read(OPT) === "1";
    if (off && !force) return Promise.resolve(null);
    const saved = read(VISIT), language: GuestLang = (read(PUBLIC_CHAT_LANGUAGE_KEY) ?? navigator.language ?? "en").toLowerCase().startsWith("es") ? "es" : "en";
    opening.current = open({ data: { source, token, session: saved && hex.test(saved) ? saved : null, device: off ? "none" : browserToken(dealer), lang: language } })
      .then((r) => {
        if (!r) return null;
        setLive({ mode: r.mode, limit: r.limit });
        // The visitor may have opted out while this was in flight: then nothing is kept unless they are saving.
        const offNow = read(OPT) === "1";
        if (r.session && (force || !offNow)) session.current = r.session;
        if (r.session && !offNow) write(VISIT, r.session);
        if (r.device && !offNow) rememberBrowser(dealer, r.device, r.deviceDays);
        return r.session;
      }).catch(() => null);
    return opening.current;
  }, [open, source, token, dealer]);

  useEffect(() => {
    setOpted(read(OPT) === "1");
    setLang((read(PUBLIC_CHAT_LANGUAGE_KEY) ?? navigator.language ?? "en").toLowerCase().startsWith("es") ? "es" : "en");
    void start(false);
  }, [start]);

  // Engaged time: only while this page is actually in view, sent every 15 seconds and when the page is hidden.
  useEffect(() => {
    let since = document.visibilityState === "visible" ? Date.now() : 0;
    const flush = () => { const s = session.current; if (!s || !since) return; const ms = Math.min(120000, Date.now() - since); since = Date.now(); if (ms >= 3000) void ping({ data: { session: s, ms } }).catch(() => undefined); };
    const timer = setInterval(() => { if (document.visibilityState === "visible") flush(); }, 15000);
    const vis = () => { if (document.visibilityState === "visible") since = Date.now(); else { flush(); since = 0; } };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", vis); };
  }, [ping]);

  const value = useMemo<Visit>(() => ({
    source, token, dealer, policy: live, session: () => session.current, ensureSession: () => (session.current ? Promise.resolve(session.current) : (opening.current = null, start(true))),
    track: (kind) => { const s = session.current; if (s) void trackFn({ data: { session: s, kind } }).catch(() => undefined); },
  }), [source, token, dealer, live, start, trackFn]);

  function optOut() {
    const known = session.current, pending = opening.current;
    write(OPT, "1"); write(VISIT, null); write(BROWSER, null); session.current = null; opening.current = null; setOpted(true);
    // Also erase a visit whose opening was still on its way when the visitor opted out.
    void Promise.resolve(pending).then((late) => { const s = known ?? late; session.current = null; if (s) return optOutFn({ data: { session: s } }); return undefined; }).catch(() => undefined);
  }
  function optIn() { write(OPT, null); setOpted(false); opening.current = null; void start(false); }
  const T = GUEST_COPY[lang];
  return <Ctx.Provider value={value}>
    {children}
    {opted !== null && <aside lang={lang} aria-label="Visit counting" className={`border-t border-border bg-card px-4 pt-3 text-xs text-muted-foreground ${bottomBar ? "pb-28" : "pb-3"}`}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 basis-64">{opted ? T.optedOut : T.notice(dealer)}</p>
        <button type="button" onClick={opted ? optIn : optOut} className="min-h-9 shrink-0 font-semibold text-foreground underline underline-offset-2">{opted ? T.optIn : T.optOut}</button>
      </div>
    </aside>}
  </Ctx.Provider>;
}
