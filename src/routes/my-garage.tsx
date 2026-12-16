import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GarageList } from "@/components/garage/GarageList";
import { GarageVerify } from "@/components/garage/GarageVerify";
import { useGarageCards, useVerifiedShopper } from "@/components/garage/Garage";
import { GARAGE_COPY, type GarageLang } from "@/lib/garage/garage";
import { PUBLIC_CHAT_LANGUAGE_KEY } from "@/lib/dave/public-chat-language";
import { ExploreMoreStrip } from "@/components/explore/ExploreMoreStrip";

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
  const [lang, setLang] = useState<GarageLang>("en");
  useEffect(() => { try { setLang((localStorage.getItem(PUBLIC_CHAT_LANGUAGE_KEY) ?? navigator.language ?? "en").toLowerCase().startsWith("es") ? "es" : "en"); } catch { /* English */ } }, []);
  const T = GARAGE_COPY[lang];
  const cards = query.data ?? [];
  return <main lang={lang} className="mx-auto min-h-screen w-full max-w-xl px-4 py-8">
    <div className="flex items-center justify-between gap-3">
      <p className="font-display text-lg font-extrabold">Dealer<span className="text-primary">IQ</span></p>
      <div className="flex gap-1" role="group" aria-label="Language / Idioma">
        {(["en", "es"] as const).map((l) => <Button key={l} type="button" size="sm" variant={lang === l ? "default" : "outline"} aria-pressed={lang === l} onClick={() => { setLang(l); try { localStorage.setItem(PUBLIC_CHAT_LANGUAGE_KEY, l); } catch { /* this visit only */ } }}>{l === "en" ? "English" : "Español"}</Button>)}
      </div>
    </div>
    <h1 className="mt-6 flex items-center gap-2 font-display text-2xl font-bold"><Warehouse className="size-6 text-primary" aria-hidden />{T.garage}</h1>
    <div className="mt-4 space-y-4">
      {loading ? <p role="status" className="text-sm text-muted-foreground">{T.loading}</p>
        : !verified ? <><h2 className="font-display text-lg font-semibold">{T.verifyTitle}</h2><GarageVerify lang={lang} /></>
        : <>
          <p className="text-sm text-muted-foreground">{T.privacy}{user?.email ? ` ${T.signedInAs(user.email)}.` : ""}</p>
          {query.isPending ? <p role="status" className="text-sm text-muted-foreground">{T.loading}</p>
            : query.error ? <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{T.errLoad}</p><Button variant="outline" onClick={() => void query.refetch()}>{T.retry}</Button></div>
            : cards.length === 0 ? <p className="text-sm text-muted-foreground">{T.empty}</p>
            : <GarageList cards={cards} lang={lang} showDealer />}
          <ExploreMoreStrip language={lang} />
        </>}
    </div>
    <p className="mt-8 text-xs text-muted-foreground"><Link to="/my-chats" className="underline">My D.A.V.E. conversations</Link></p>
  </main>;
}
