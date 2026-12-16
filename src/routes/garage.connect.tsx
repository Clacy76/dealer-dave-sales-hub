import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { GarageConnect } from "@/components/garage/GarageConnect";
import { EXPORT_COPY } from "@/lib/garage/export";
import type { GarageLang } from "@/lib/garage/garage";
import { PUBLIC_CHAT_LANGUAGE_KEY } from "@/lib/dave/public-chat-language";

export const Route = createFileRoute("/garage/connect")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Send saved cars to HarborShield 360 — DealerIQ" }, { name: "description", content: "Choose which of your saved vehicles to copy to HarborShield 360." },
    { name: "robots", content: "noindex" }, { name: "referrer", content: "no-referrer" },
  ] }),
  component: Connect,
});

function Connect() {
  // Read as plain text exactly as sent; these values are never used as an address.
  const [params] = useState(() => { const p = new URLSearchParams(window.location.search); return { state: p.get("state"), challenge: p.get("code_challenge") }; });
  const [lang, setLang] = useState<GarageLang>("en");
  useEffect(() => { try { setLang((localStorage.getItem(PUBLIC_CHAT_LANGUAGE_KEY) ?? navigator.language ?? "en").toLowerCase().startsWith("es") ? "es" : "en"); } catch { /* English */ } }, []);
  const choose = (l: GarageLang) => { setLang(l); try { localStorage.setItem(PUBLIC_CHAT_LANGUAGE_KEY, l); } catch { /* this visit only */ } };
  return <div lang={lang} className="garage-light min-h-screen">
    <header className="bg-garage-navy text-garage-navy-foreground">
      <div className="mx-auto grid w-full max-w-xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2">
        <p className="font-display text-2xl font-extrabold italic tracking-tight">Dealer IQ</p>
        <div className="flex gap-1" role="group" aria-label={lang === "es" ? "Idioma" : "Language"}>
          {(["en", "es"] as const).map((l) => <Button key={l} type="button" size="sm" variant={lang === l ? "secondary" : "ghost"} aria-pressed={lang === l} className="min-h-11" onClick={() => choose(l)}>{l === "en" ? "English" : "Español"}</Button>)}
        </div>
      </div>
    </header>
    <main className="mx-auto w-full max-w-xl px-4 pb-10 pt-6">
      <h1 className="mb-4 font-display text-3xl font-extrabold tracking-tight">{EXPORT_COPY[lang].title}</h1>
      <GarageConnect state={params.state} challenge={params.challenge} lang={lang} />
    </main>
  </div>;
}
