import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck, Warehouse } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth";
import { PUBLIC_CHAT_LANGUAGE_KEY } from "@/lib/dave/public-chat-language";
import { garageList, garageSave } from "@/lib/garage/garage.functions";
import { clearPendingSave, GARAGE_COPY, GARAGE_TOKEN, rememberPendingSave, takePendingSave, type GarageCard, type GarageLang } from "@/lib/garage/garage";
import { GarageList } from "./GarageList";
import { GarageVerify } from "./GarageVerify";
import { ExploreMoreStrip } from "@/components/explore/ExploreMoreStrip";
import { EXPLORE_MORE_COPY } from "@/lib/explore-more";

type Garage = { lang: GarageLang; verified: boolean; count: number; isSaved: (token: string) => boolean; savingToken: string | null; save: (token: string, title: string) => void; open: () => void };
const Ctx = createContext<Garage | null>(null);
/** Null where a page has no garage (other chat surfaces): the buttons below then render nothing. */
export const useGarage = () => useContext(Ctx);
const readLang = (): GarageLang => { try { return (localStorage.getItem(PUBLIC_CHAT_LANGUAGE_KEY) ?? navigator.language ?? "en").toLowerCase().startsWith("es") ? "es" : "en"; } catch { return "en"; } };

/** The signed-in person counts as verified only with a confirmed email on a real account; the server and database re-check this on every call. */
export function useVerifiedShopper() {
  const { user, loading } = useAuth();
  return { loading, user, verified: !!(user?.email && user.email_confirmed_at && user.is_anonymous !== true) };
}
export function useGarageCards(store: string | null, enabled = true) {
  const { user, verified } = useVerifiedShopper();
  const list = useServerFn(garageList);
  return useQuery({ queryKey: ["garage", user?.id ?? null, store], queryFn: () => list({ data: { store } }), enabled: verified && enabled, retry: false, staleTime: 30_000 });
}

/**
 * My Garage on a store's vehicle page: Save buttons, the saved-cars panel and the inline email-code step.
 * A car chosen before verifying is carried through the code step and saved exactly once afterwards.
 */
/**
 * `storeToken` null (a website chat before any of the store's cars is known) keeps saving available and shows no list.
 * `onAsk` lets a page take Ask DAVE itself; `newTab` opens garage links outside a framed page.
 */
export function GarageProvider({ storeToken, dealer, children, onAsk, newTab = false }: { storeToken: string | null; dealer: string; children: ReactNode; onAsk?: (card: GarageCard) => void; newTab?: boolean }) {
  const { verified, loading } = useVerifiedShopper();
  const qc = useQueryClient();
  const saveFn = useServerFn(garageSave);
  const query = useGarageCards(storeToken, storeToken !== null);
  const [lang, setLang] = useState<GarageLang>("en"), [panel, setPanel] = useState(false), [pending, setPending] = useState<{ token: string; title: string } | null>(null), [savingToken, setSavingToken] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState<string[]>([]);
  const inFlight = useRef<Set<string>>(new Set());
  // Follows the page's English/Español switch while open (the chat language toggle announces each change).
  useEffect(() => { setLang(readLang()); const sync = () => setLang(readLang()); window.addEventListener("dealeriq:website-chat-language", sync); return () => window.removeEventListener("dealeriq:website-chat-language", sync); }, []);
  const T = GARAGE_COPY[lang];
  const cards: GarageCard[] = query.data ?? [];

  const doSave = useCallback(async (token: string, title: string | null) => {
    if (inFlight.current.has(token)) return;
    inFlight.current.add(token); setSavingToken(token);
    const copy = GARAGE_COPY[readLang()];
    try {
      const r = await saveFn({ data: { token } });
      setJustSaved((x) => (x.includes(token) ? x : [...x, token]));
      if (r.created) toast.success(copy.savedToast(title), { description: EXPLORE_MORE_COPY[readLang()].reminder });
      else toast.success(copy.already(title));
      await qc.invalidateQueries({ queryKey: ["garage"] });
    } catch (e) { toast.error(e instanceof Error && e.message ? e.message : copy.errSave); }
    finally { inFlight.current.delete(token); setSavingToken(null); }
  }, [saveFn, qc]);

  // A car chosen before verifying: saved once, as soon as this browser holds a verified session (typed code or the emailed link).
  useEffect(() => {
    if (loading || !verified) return;
    const stored = takePendingSave();
    const token = pending?.token ?? stored?.token;
    if (!token) return;
    setPending(null);
    void doSave(token, pending?.title ?? stored?.title ?? null);
  }, [verified, loading, pending, doSave]);

  const value = useMemo<Garage>(() => ({
    lang, verified, count: cards.length, savingToken,
    isSaved: (token) => verified && (justSaved.includes(token) || cards.some((c) => c.token === token)),
    save: (token, title) => {
      if (!GARAGE_TOKEN.test(token)) return;
      setLang(readLang());
      if (verified) return void doSave(token, title);
      rememberPendingSave(token, title); setPending({ token, title }); setPanel(true);
    },
    open: () => { setLang(readLang()); setPanel(true); },
  }), [lang, verified, cards, savingToken, justSaved, doSave]);

  function close(open: boolean) { setPanel(open); if (!open && !verified) { setPending(null); clearPendingSave(); } }
  return <Ctx.Provider value={value}>
    {children}
    <Sheet open={panel} onOpenChange={close}>
      <SheetContent side="right" lang={lang} className="garage-light w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="text-left"><SheetTitle className="flex items-center gap-2 font-display"><Warehouse className="size-5 text-primary" aria-hidden />{verified ? T.garage : T.verifyTitle}</SheetTitle>
          <SheetDescription>{verified ? T.privacy : dealer}</SheetDescription></SheetHeader>
        <div className="mt-4 space-y-4">
          {!verified ? <GarageVerify lang={lang} pendingTitle={pending?.title ?? null} />
            : storeToken === null ? <p className="text-sm text-muted-foreground">{T.emptyStore(dealer)}</p>
            : query.isPending ? <p role="status" className="text-sm text-muted-foreground">{T.loading}</p>
            : query.error ? <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{T.errLoad}</p><Button variant="outline" onClick={() => void query.refetch()}>{T.retry}</Button></div>
            : cards.length === 0 ? <p className="text-sm text-muted-foreground">{T.emptyStore(dealer)}</p>
            : <GarageList cards={cards} lang={lang} currentToken={storeToken} newTab={newTab} {...(onAsk ? { onAsk: (card: GarageCard) => { setPanel(false); onAsk(card); } } : {})} onReopenHere={() => { setPanel(false); setTimeout(() => document.getElementById("daive-chat")?.scrollIntoView({ block: "start" }), 50); }} />}
          {verified && <ExploreMoreStrip language={lang} prominent />}
          {verified && <Button asChild variant="link" className="h-auto px-0"><a href="/my-garage" {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{T.all}</a></Button>}
        </div>
      </SheetContent>
    </Sheet>
  </Ctx.Provider>;
}

/** Save this car to My Garage. Renders nothing on pages without a garage. */
export function SaveToGarageButton({ token, title, compact = false, className = "" }: { token: string | null | undefined; title: string; compact?: boolean; className?: string }) {
  const g = useGarage();
  if (!g || !token || !GARAGE_TOKEN.test(token)) return null;
  const T = GARAGE_COPY[g.lang], saved = g.isSaved(token), saving = g.savingToken === token;
  return <Button type="button" size={compact ? "sm" : "default"} variant={saved ? "secondary" : "outline"} aria-pressed={saved} disabled={saving} className={`h-auto min-h-11 whitespace-normal ${className}`}
    onClick={() => (saved ? g.open() : g.save(token, title))}>
    {saved ? <BookmarkCheck className="size-4 shrink-0" /> : <Bookmark className="size-4 shrink-0" />}{saving ? T.saving : saved ? T.saved : T.save}
  </Button>;
}

/** Opens the shopper's saved cars (or the email-code step first). */
export function GarageButton({ className = "" }: { className?: string }) {
  const g = useGarage();
  if (!g) return null;
  const T = GARAGE_COPY[g.lang];
  return <Button type="button" variant="outline" className={`min-h-11 ${className}`} onClick={g.open}><Warehouse className="size-4 shrink-0" />{T.garage}{g.verified && g.count > 0 ? ` (${g.count})` : ""}</Button>;
}
