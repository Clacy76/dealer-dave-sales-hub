import { useCallback, useEffect, useRef, useState } from "react";
import { Play, ScanLine, Search, Volume2, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { PUBLIC_CHAT_LANGUAGE_KEY } from "@/lib/dave/public-chat-language";
import { readShopping, storageKey } from "@/lib/consumer/shopping";
import { readWelcome, rememberWelcome, shouldAutoWelcome, WELCOME_COPY, type WelcomeLang } from "@/lib/consumer/welcome";
import video from "@/assets/scan-ask-drive.mp4.asset.json";
import poster from "@/assets/scan-ask-drive-poster.jpg.asset.json";

const deviceLang = (): WelcomeLang => { try { return (localStorage.getItem(PUBLIC_CHAT_LANGUAGE_KEY) ?? navigator.language ?? "en").toLowerCase().startsWith("es") ? "es" : "en"; } catch { return "en"; } };

/** Opens by itself only on a first open of the customer app; `show()` replays it on request (How it works). */
export function useCustomerWelcome() {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const decided = useRef(false);
  useEffect(() => {
    if (loading || decided.current) return;
    decided.current = true;
    let hasShopperData = false;
    try { const saved = readShopping(localStorage.getItem(storageKey(null))); hasShopperData = saved.cars.length > 0 || saved.preferences.trim().length > 0; } catch { hasShopperData = true; }
    if (shouldAutoWelcome({ stored: readWelcome(), authLoading: false, signedIn: !!user, hasShopperData })) setOpen(true);
  }, [loading, user]);
  return { open, show: useCallback(() => setOpen(true), []), close: useCallback(() => setOpen(false), []) };
}

/**
 * First-launch welcome for the customer app. Never mounted on vehicle QR pages, staff workspaces or the website widget.
 * Skip is always available, and a video that cannot load or play never stops the shopper from continuing.
 */
export function CustomerWelcome({ open, onClose, language, browseHref, onScan }: { open: boolean; onClose: () => void; language?: WelcomeLang; browseHref?: string | null; onScan?: () => void }) {
  const [lang, setLang] = useState<WelcomeLang>(language ?? "en");
  const [muted, setMuted] = useState(false), [needsTap, setNeedsTap] = useState(false), [failed, setFailed] = useState(false), [ended, setEnded] = useState(false), [browseHelp, setBrowseHelp] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (open) setLang(language ?? deviceLang()); }, [open, language]);
  // Try with sound first, then muted (browsers usually allow that), then leave a tap-to-play button.
  useEffect(() => {
    if (!open) return;
    setFailed(false); setEnded(false); setNeedsTap(false); setBrowseHelp(false); setMuted(false);
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    void (async () => {
      try { el.muted = false; await el.play(); }
      catch {
        if (cancelled) return;
        try { el.muted = true; setMuted(true); await el.play(); }
        catch { if (!cancelled) setNeedsTap(true); }
      }
    })();
    return () => { cancelled = true; el.pause(); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { rememberWelcome("skipped"); onClose(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  const T = WELCOME_COPY[lang];
  const finish = (outcome: "done" | "skipped") => { rememberWelcome(outcome); onClose(); };
  const leave = () => finish(ended || failed ? "done" : "skipped");
  const tapPlay = () => { const el = ref.current; if (!el) return; el.play().then(() => setNeedsTap(false)).catch(() => setFailed(true)); };
  const toggleSound = () => { const el = ref.current; if (!el) return; el.muted = !el.muted; setMuted(el.muted); };
  const chooseLang = (l: WelcomeLang) => { setLang(l); try { localStorage.setItem(PUBLIC_CHAT_LANGUAGE_KEY, l); } catch { /* this visit only */ } };

  return <div role="dialog" aria-modal="true" aria-labelledby="customer-welcome-title" lang={lang} className="garage-light fixed inset-0 z-50 overflow-y-auto">
    <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-4 pb-6">
      <div className="sticky top-0 z-10 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-background py-2">
        <div className="flex gap-1" role="group" aria-label={T.language}>
          {(["en", "es"] as const).map((l) => <Button key={l} type="button" size="sm" variant={lang === l ? "secondary" : "ghost"} aria-pressed={lang === l} className="min-h-11" onClick={() => chooseLang(l)}>{l === "en" ? "English" : "Español"}</Button>)}
        </div>
        <Button type="button" variant="outline" className="min-h-11" onClick={leave}><X className="size-4" />{ended || failed ? T.close : T.skip}</Button>
      </div>
      <h1 id="customer-welcome-title" className="mt-3 font-display text-3xl font-extrabold tracking-tight">{T.title}</h1>
      <div className="relative mt-4 overflow-hidden rounded-2xl bg-garage-navy">
        <video ref={ref} src={video.url} poster={poster.url} controls playsInline preload="auto" width={1920} height={1080} aria-label={T.video}
          className="block aspect-video h-auto w-full object-contain"
          onPlay={() => { setNeedsTap(false); setEnded(false); }} onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
          onEnded={() => { setEnded(true); rememberWelcome("done"); }} onError={() => { setFailed(true); setNeedsTap(false); }} />
        {needsTap && !failed && <button type="button" onClick={tapPlay} className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-garage-navy/50 font-display text-lg font-bold text-garage-navy-foreground">
          <span className="flex size-16 items-center justify-center rounded-full bg-garage-navy-foreground text-garage-navy"><Play className="size-8 fill-current" aria-hidden /></span>{T.tapToPlay}</button>}
      </div>
      {!failed && <Button type="button" variant="outline" className="mt-2 min-h-11 self-start" aria-pressed={!muted} onClick={toggleSound}>{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}{muted ? T.soundOn : T.soundOff}</Button>}
      {failed && <p role="alert" className="mt-3 rounded-xl border border-border bg-secondary p-3 text-sm">{T.failed}</p>}
      <p className="mt-4 text-lg leading-snug">{T.body}</p>
      {(ended || failed) && <section aria-labelledby="customer-welcome-next" className="mt-5 space-y-3">
        <h2 id="customer-welcome-next" className="font-display text-lg font-bold">{T.next}</h2>
        {onScan ? <Button type="button" className="min-h-14 w-full rounded-xl text-base font-bold" onClick={() => { finish("done"); onScan(); }}><ScanLine className="size-5" />{T.scan}</Button>
          : <Button asChild className="min-h-14 w-full rounded-xl text-base font-bold"><a href="/take-dave" onClick={() => rememberWelcome("done")}><ScanLine className="size-5" />{T.scan}</a></Button>}
        {browseHref ? <Button asChild variant="outline" className="min-h-14 w-full rounded-xl text-base font-bold"><a href={browseHref} onClick={() => rememberWelcome("done")}><Search className="size-5" />{T.browse}</a></Button>
          : <Button type="button" variant="outline" className="min-h-14 w-full rounded-xl text-base font-bold" aria-expanded={browseHelp} onClick={() => setBrowseHelp(true)}><Search className="size-5" />{T.browse}</Button>}
        {browseHelp && <p role="status" className="rounded-xl border border-border bg-secondary p-3 text-sm">{T.browseHelp}</p>}
      </section>}
    </div>
  </div>;
}
