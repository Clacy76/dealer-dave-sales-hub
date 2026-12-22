import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Bot, CarFront, Search, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { GarageList } from "@/components/garage/GarageList";
import { GarageVerify } from "@/components/garage/GarageVerify";
import { SendToHarborShield } from "@/components/garage/GarageConnect";
import { NetworkGaragePanel } from "@/components/network/NetworkGaragePanel";
import { useGarageCards, useVerifiedShopper } from "@/components/garage/Garage";
import { askDavePath, canReopen, filterGarage, GARAGE_COPY, GARAGE_UI, garageInitials, type GarageLang } from "@/lib/garage/garage";
import { PUBLIC_CHAT_LANGUAGE_KEY } from "@/lib/dave/public-chat-language";
import { ExploreMoreStrip } from "@/components/explore/ExploreMoreStrip";
import { CustomerWelcome, useCustomerWelcome } from "@/components/consumer/CustomerWelcome";
import { WELCOME_COPY } from "@/lib/consumer/welcome";

export const Route = createFileRoute("/my-garage")({
  ssr: false,
  head: () => ({ meta: [
    { title: "My Garage — DealerIQ" }, { name: "description", content: "Your private list of saved vehicles and notes. Verify your email to open it on any device." },
    { property: "og:title", content: "My Garage — DealerIQ" }, { property: "og:description", content: "Your private saved vehicles and notes." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: MyGarage,
});

function MyGarage() {
  const { verified, loading, user } = useVerifiedShopper();
  const query = useGarageCards(null);
  const [lang, setLang] = useState<GarageLang>("en"), [searching, setSearching] = useState(false), [q, setQ] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const welcome = useCustomerWelcome();
  useEffect(() => { try { setLang((localStorage.getItem(PUBLIC_CHAT_LANGUAGE_KEY) ?? navigator.language ?? "en").toLowerCase().startsWith("es") ? "es" : "en"); } catch { /* English */ } }, []);
  useEffect(() => { if (searching) searchRef.current?.focus(); }, [searching]);
  const T = GARAGE_COPY[lang], U = GARAGE_UI[lang];
  const cards = query.data ?? [];
  const shown = searching ? filterGarage(cards, q) : cards;
  const dealers = [...new Set(cards.map((c) => c.dealer).filter(Boolean))];
  const oneDealer = dealers.length === 1 ? dealers[0] : null;
  const reopenable = cards.filter((c) => canReopen(c.state));
  const stores = dealers.flatMap((d) => { const c = reopenable.find((x) => x.dealer === d && x.state === "available") ?? reopenable.find((x) => x.dealer === d); return c ? [{ dealer: d, token: c.token }] : []; });
  const daveCar = reopenable.find((c) => c.state === "available") ?? reopenable[0];
  const initials = verified ? garageInitials(user?.user_metadata?.["full_name"], user?.email) : "";
  const chooseLang = (l: string) => { const next: GarageLang = l === "es" ? "es" : "en"; setLang(next); try { localStorage.setItem(PUBLIC_CHAT_LANGUAGE_KEY, next); } catch { /* this visit only */ } };
  const top = () => window.scrollTo({ top: 0 });
  const tab = "flex min-h-16 flex-col items-center justify-center gap-0.5 text-sm";

  return <div lang={lang} className="garage-light min-h-screen">
    <header className="bg-garage-navy text-garage-navy-foreground">
      <div className="mx-auto grid w-full max-w-xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2">
        <p className="font-display text-2xl font-extrabold italic tracking-tight">Dealer IQ</p>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" aria-label={U.account} className="flex size-11 items-center justify-center rounded-full bg-garage-navy-foreground font-display text-base font-extrabold text-garage-navy">{initials || <UserRound className="size-5" aria-hidden />}</button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" lang={lang} className="garage-light w-64">
            {verified && user?.email && <><DropdownMenuLabel className="break-all font-normal text-muted-foreground">{T.signedInAs(user.email)}</DropdownMenuLabel><DropdownMenuSeparator /></>}
            <DropdownMenuLabel>{U.language}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={lang} onValueChange={chooseLang}>
              <DropdownMenuRadioItem value="en" className="min-h-11">English</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="es" className="min-h-11">Español</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="min-h-11" onSelect={welcome.show}>{WELCOME_COPY[lang].howItWorks}</DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11"><Link to="/my-chats">{U.conversations}</Link></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>

    <main className={`mx-auto w-full max-w-xl px-3 pt-6 ${verified ? "pb-28" : "pb-10"}`}>
      <div className="px-1">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">{T.garage}</h1>
        {verified && query.data && <p className="mt-1 text-base text-muted-foreground">{U.count(cards.length)} <span aria-hidden className="mx-2">•</span> {U.privateNotes}</p>}
        {verified && oneDealer && <p className="mt-1 text-base">{oneDealer}</p>}
      </div>
      <div className="mt-5">
        {loading ? <p role="status" className="px-1 text-sm text-muted-foreground">{T.loading}</p>
          : !verified ? <div className="space-y-4 px-1"><h2 className="font-display text-lg font-semibold">{T.verifyTitle}</h2><GarageVerify lang={lang} /></div>
          : <>
            {searching && <div role="search" className="mb-4 space-y-2 px-1">
              <label htmlFor="garage-search" className="block text-sm font-medium">{U.searchLabel}</label>
              <Input id="garage-search" ref={searchRef} type="search" className="h-12 text-base" placeholder={U.searchPh} value={q} onChange={(e) => setQ(e.target.value)} />
              {stores.map((s) => <Button key={s.token} asChild variant="outline" className="h-auto min-h-11 w-full whitespace-normal"><a href={askDavePath(s.token)}><Search className="size-4 shrink-0" />{U.browse(s.dealer)}</a></Button>)}
            </div>}
            {query.isPending ? <p role="status" className="px-1 text-sm text-muted-foreground">{T.loading}</p>
              : query.error ? <div className="space-y-2 px-1"><p role="alert" className="text-sm text-destructive">{T.errLoad}</p><Button variant="outline" onClick={() => void query.refetch()}>{T.retry}</Button></div>
              : cards.length === 0 ? <p className="px-1 text-sm text-muted-foreground">{T.empty}</p>
              : shown.length === 0 ? <p role="status" className="px-1 text-sm text-muted-foreground">{U.searchNone}</p>
              : <GarageList cards={shown} lang={lang} showDealer={!oneDealer} />}
            {cards.length > 0 && <NetworkGaragePanel cards={cards} userId={user?.id ?? null} />}
            {cards.length > 0 && <SendToHarborShield lang={lang} />}
            <ExploreMoreStrip language={lang} prominent />
            <p className="mt-6 px-1 text-xs text-muted-foreground">{T.privacy}</p>
          </>}
      </div>
    </main>

    <CustomerWelcome open={welcome.open} onClose={welcome.close} language={lang} browseHref={stores[0] ? askDavePath(stores[0].token) : null} />
    {verified && <nav aria-label={U.navLabel} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid w-full max-w-xl grid-cols-3">
        <button type="button" aria-pressed={searching} className={`${tab} ${searching ? "font-bold text-primary" : "text-muted-foreground"}`} onClick={() => { setSearching(true); top(); searchRef.current?.focus(); }}><Search className="size-7" aria-hidden />{U.search}</button>
        <button type="button" {...(searching ? {} : { "aria-current": "page" as const })} className={`${tab} ${searching ? "text-muted-foreground" : "font-bold text-primary"}`} onClick={() => { setSearching(false); setQ(""); top(); }}><CarFront className="size-7" aria-hidden />{T.garage}</button>
        {daveCar ? <a href={askDavePath(daveCar.token)} aria-label={U.askDaveAbout(daveCar.title)} className={`${tab} text-muted-foreground`}><Bot className="size-7" aria-hidden />{U.dave}</a>
          : <Link to="/my-chats" className={`${tab} text-muted-foreground`}><Bot className="size-7" aria-hidden />{U.dave}</Link>}
      </div>
    </nav>}
  </div>;
}
