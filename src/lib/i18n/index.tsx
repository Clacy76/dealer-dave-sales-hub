import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { applyToDocument, readLocal, sanitize, writeLocal, type UiPrefs } from "@/lib/ui-prefs";
import { translate, navLabel, type MsgKey } from "./messages";
import { loadDashboard } from "@/lib/dashboard-settings";

type Ctx = { prefs: UiPrefs; update: (p: Partial<UiPrefs> | ((cur: UiPrefs) => UiPrefs)) => void; lang: string; t: (k: MsgKey) => string; nav: (label: string) => string; setDealerPalette: (p: string | null) => void };
const PrefsCtx = createContext<Ctx>({ prefs: {}, update: () => {}, lang: "en", t: (k) => translate("en", k), nav: (l) => l, setDealerPalette: () => {} });
export const usePrefs = () => useContext(PrefsCtx);
export const useT = () => useContext(PrefsCtx).t;

export function PrefsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<UiPrefs>({});
  const [deviceReady, setDeviceReady] = useState(false);
  const [dealerPalette, setDealer] = useState<string | null>(null);

  // Device copy first (already painted by the head bootstrap), then the signed-in user's saved copy wins.
  useEffect(() => { setPrefs(readLocal()); setDeviceReady(true); }, []);
  useEffect(() => {
    if (!user) return;
    void supabase.from("profiles").select("ui_prefs").eq("id", user.id).maybeSingle().then(({ data }) => {
      const saved = sanitize(data?.ui_prefs);
      if (Object.keys(saved).length) { setPrefs(saved); writeLocal(saved); }
    });
  }, [user]);

  useEffect(() => {
    if (!deviceReady) return;
    applyToDocument(prefs, dealerPalette);
    if (prefs.theme !== "system" && prefs.theme) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => applyToDocument(prefs, dealerPalette);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [prefs, dealerPalette, deviceReady]);

  const update = useCallback<Ctx["update"]>((p) => {
    setPrefs((cur) => {
      const next = sanitize(typeof p === "function" ? p(cur) : { ...cur, ...p });
      writeLocal(next);
      if (user) void Promise.all([loadDashboard(user.id, "c"), loadDashboard(user.id, "d")]).then(([c, d]) => {
        const dashboardLayouts = { ...(c ? { c } : {}), ...(d ? { d } : {}) };
        return supabase.from("profiles").update({ ui_prefs: { ...next, dashboardLayouts } }).eq("id", user.id);
      });
      return next;
    });
  }, [user]);

  const setDealerPalette = useCallback((p: string | null) => {
    setDealer(p);
    try { if (p) localStorage.setItem("diq-dealer-palette", p); else localStorage.removeItem("diq-dealer-palette"); } catch { /* ignore */ }
  }, []);

  const lang = prefs.lang ?? "en";
  const t = useCallback((k: MsgKey) => translate(lang, k), [lang]);
  const nav = useCallback((l: string) => navLabel(lang, l), [lang]);
  return <PrefsCtx.Provider value={{ prefs, update, lang, t, nav, setDealerPalette }}>{children}</PrefsCtx.Provider>;
}
