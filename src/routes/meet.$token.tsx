import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Phone, Mail, Contact, MessageCircle, Send, CheckCircle2, Globe } from "lucide-react";
import { getSalesPublicCard, salesCardChat, submitSalesCardLead } from "@/lib/sales/card.functions";
import { buildVCard, cardInitials, DEALERIQ_WEBSITE, salesCardGreeting, salesCardUrl, SALES_CARD_TOKEN } from "@/lib/sales/card";
import { SAMPLE_SHOWROOM_URL } from "@/lib/sales/sales";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/meet/$token")({
  loader: ({ params }) => (SALES_CARD_TOKEN.test(params.token) ? getSalesPublicCard({ data: { token: params.token } }) : null),
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.display_name} · DealerIQ` : "DealerIQ digital card";
    const d = loaderData ? `Meet ${loaderData.display_name}${loaderData.title ? `, ${loaderData.title}` : ""} at DealerIQ, and talk to D.A.I.V.E. about putting a salesperson on every car.` : "DealerIQ team digital business card.";
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }, { property: "og:type", content: "profile" }, { name: "twitter:card", content: "summary" }] };
  },
  component: MeetPage,
});

type Lang = "en" | "es";
const COPY = {
  en: { site: "Visit DealerIQ Website", save: "Save contact", call: "Call", email: "Email", talk: "Talk to D.A.I.V.E. about DealerIQ", talkSub: "Ask how DealerIQ puts a salesperson on every car, 24/7.", contact: (n: string) => `Have ${n} contact me`, you: "You", send: "Send", msg: "Message D.A.I.V.E.", name: "Your name", store: "Dealership", phone: "Phone", mail: "Email", note: "Anything to add?", consent: (n: string) => `I agree to share this request${""} and my D.A.I.V.E. conversation with ${n} at DealerIQ so they can contact me about DealerIQ. No unrelated marketing or automatic texts.`, submit: "Send request", thanks: (n: string) => `Thanks! ${n} will reach out soon.`, ai: "D.A.I.V.E. is an AI assistant and can make mistakes. Pricing comes from your DealerIQ rep.", sample: "See a sample showroom (demo data)", unavailable: "This card isn't available." },
  es: { site: "Visitar el sitio web de DealerIQ", save: "Guardar contacto", call: "Llamar", email: "Correo", talk: "Hable con D.A.I.V.E. sobre DealerIQ", talkSub: "Pregunte cómo DealerIQ pone un vendedor en cada auto, 24/7.", contact: (n: string) => `Que ${n} me contacte`, you: "Usted", send: "Enviar", msg: "Mensaje para D.A.I.V.E.", name: "Su nombre", store: "Concesionario", phone: "Teléfono", mail: "Correo", note: "¿Algo más?", consent: (n: string) => `Acepto compartir esta solicitud y mi conversación con D.A.I.V.E. con ${n} de DealerIQ para que me contacte sobre DealerIQ. Sin publicidad ajena ni mensajes automáticos.`, submit: "Enviar solicitud", thanks: (n: string) => `¡Gracias! ${n} le contactará pronto.`, ai: "D.A.I.V.E. es un asistente de IA y puede equivocarse. Los precios los da su representante de DealerIQ.", sample: "Ver un showroom de muestra (datos de demostración)", unavailable: "Esta tarjeta no está disponible." },
} as const;

function visitorId() {
  try { let v = localStorage.getItem("diq-meet-visitor"); if (!v) { v = crypto.randomUUID(); localStorage.setItem("diq-meet-visitor", v); } return v; } catch { return crypto.randomUUID(); }
}

function MeetPage() {
  const card = Route.useLoaderData();
  const { token } = Route.useParams();
  const chat = useServerFn(salesCardChat);
  const lead = useServerFn(submitSalesCardLead);
  const [lang, setLang] = useState<Lang>("en");
  const [chatOpen, setChatOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [msgs, setMsgs] = useState<{ role: "dave" | "customer"; body: string }[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const visitor = useRef("");
  useEffect(() => { visitor.current = visitorId(); try { const s = localStorage.getItem("diq-meet-lang"); if (s === "es" || s === "en") setLang(s); else if (navigator.language.toLowerCase().startsWith("es")) setLang("es"); } catch { /* optional */ } }, []);
  if (!card) return <main className="grid min-h-screen place-items-center bg-sidebar p-6 text-center text-sidebar-foreground"><div className="space-y-3"><BrandLogo className="mx-auto" /><p>{COPY.en.unavailable}</p></div></main>;
  const T = COPY[lang]; const first = card.display_name.split(" ")[0] ?? card.display_name;

  function switchLang(l: Lang) { setLang(l); try { localStorage.setItem("diq-meet-lang", l); } catch { /* optional */ } if (msgs.length <= 1 && chatOpen) setMsgs([{ role: "dave", body: salesCardGreeting(first, l) }]); }
  function saveContact() {
    const blob = new Blob([buildVCard(card!, salesCardUrl(token))], { type: "text/vcard;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${card!.display_name.replace(/[^\w]+/g, "-")}-DealerIQ.vcf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function openChat() { setChatOpen(true); if (!msgs.length) setMsgs([{ role: "dave", body: salesCardGreeting(first, lang) }]); }
  async function send() {
    const m = text.trim(); if (!m || busy) return;
    setBusy(true); setErr(""); const next = [...msgs, { role: "customer" as const, body: m }]; setMsgs(next); setText("");
    const r = await chat({ data: { token, visitor: visitor.current, language: lang, history: msgs.slice(-16), message: m } }).catch(() => ({ ok: false as const, error: T.ai }));
    if (r.ok) setMsgs([...next, { role: "dave", body: r.reply }]); else setErr(r.error);
    setBusy(false);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    if (!f.get("consent")) { setErr(lang === "es" ? "Marque la casilla de consentimiento." : "Please agree to be contacted."); return; }
    setBusy(true); setErr("");
    const transcript = msgs.slice(1).map((m) => `${m.role === "dave" ? "D.A.I.V.E." : "Prospect"}: ${m.body}`).join("\n").slice(-2400);
    const r = await lead({ data: { token, visitor: visitor.current, name: String(f.get("name") ?? ""), store: String(f.get("store") ?? ""), phone: String(f.get("phone") ?? ""), email: String(f.get("email") ?? ""), message: [String(f.get("note") ?? "").trim(), transcript && `D.A.I.V.E. chat:\n${transcript}`].filter(Boolean).join("\n\n").slice(0, 3000), consent: true } }).catch(() => ({ ok: false as const, error: "Could not send. Please try again." }));
    setBusy(false); if (r.ok) setSent(true); else setErr(r.error);
  }

  return (
    <main lang={lang} className="min-h-screen bg-sidebar px-4 py-6 text-sidebar-foreground">
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-between gap-2">
          <BrandLogo />
          <div role="group" aria-label="Language" className="inline-flex overflow-hidden rounded-md border border-sidebar-border text-sm font-semibold">
            {(["en", "es"] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => switchLang(l)} className={`min-h-10 px-3 ${lang === l ? "bg-primary text-primary-foreground" : "hover:bg-sidebar-accent"}`}>{l === "en" ? "English" : "Español"}</button>)}
          </div>
        </div>
        <section className="overflow-hidden rounded-2xl bg-card text-card-foreground shadow-lg">
          <div className="h-2 bg-primary" />
          <div className="px-6 pb-6 pt-5 text-center">
            {card.photo ? <img src={card.photo} alt={card.display_name} width={104} height={104} className="mx-auto size-26 rounded-full object-cover ring-4 ring-primary/30" />
              : <div aria-hidden="true" className="mx-auto grid size-26 place-items-center rounded-full bg-muted font-display text-3xl font-bold text-muted-foreground ring-4 ring-primary/30">{cardInitials(card.display_name)}</div>}
            <h1 className="mt-3 font-display text-2xl font-bold">{card.display_name}</h1>
            {card.title && <p className="text-muted-foreground">{card.title}</p>}
            <p className="mt-1 font-semibold text-primary">DealerIQ</p>
            {card.bio && <p className="mt-3 text-sm">{card.bio}</p>}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Button variant="outline" onClick={saveContact} className="flex-col gap-1 py-6"><Contact className="size-5" /><span className="text-xs">{T.save}</span></Button>
              {card.phone ? <Button asChild variant="outline" className="flex-col gap-1 py-6"><a href={`tel:${card.phone.replace(/[^\d+]/g, "")}`}><Phone className="size-5" /><span className="text-xs">{T.call}</span></a></Button> : <span />}
              {card.email ? <Button asChild variant="outline" className="flex-col gap-1 py-6"><a href={`mailto:${card.email}`}><Mail className="size-5" /><span className="text-xs">{T.email}</span></a></Button> : <span />}
            </div>
            <Button asChild className="mt-3 h-12 w-full text-base"><a href={DEALERIQ_WEBSITE} target="_blank" rel="noopener noreferrer"><Globe className="mr-2 size-5" />{T.site}</a></Button>
          </div>
        </section>

        <section className="rounded-2xl bg-card p-5 text-card-foreground shadow-lg">
          {!chatOpen ? (
            <button type="button" onClick={openChat} className="flex w-full items-center gap-3 text-left">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><MessageCircle className="size-6" /></span>
              <span><span className="block font-semibold">{T.talk}</span><span className="block text-sm text-muted-foreground">{T.talkSub}</span></span>
            </button>
          ) : (
            <div className="space-y-3">
              <h2 className="font-semibold">{T.talk}</h2>
              <div aria-live="polite" className="max-h-80 space-y-2 overflow-y-auto">
                {msgs.map((m, i) => <p key={i} className={`rounded-lg p-3 text-sm ${m.role === "dave" ? "bg-muted" : "ml-8 bg-primary/10"}`}><b>{m.role === "dave" ? "D.A.I.V.E." : T.you}: </b>{m.body}</p>)}
                {busy && <p className="text-sm text-muted-foreground" role="status">D.A.I.V.E. …</p>}
              </div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                <Input aria-label={T.msg} maxLength={800} value={text} onChange={(e) => setText(e.target.value)} />
                <Button type="submit" size="icon" aria-label={T.send} disabled={busy || !text.trim()}><Send className="size-4" /></Button>
              </form>
              <p className="text-xs text-muted-foreground">{T.ai} <a className="underline" href={SAMPLE_SHOWROOM_URL} target="_blank" rel="noreferrer">{T.sample}</a></p>
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-card p-5 text-card-foreground shadow-lg">
          {sent ? <p className="flex items-center gap-2 font-medium"><CheckCircle2 className="size-5 text-primary" />{T.thanks(first)}</p>
            : !formOpen ? <Button className="w-full" size="lg" onClick={() => setFormOpen(true)}>{T.contact(first)}</Button>
            : <form onSubmit={submit} className="space-y-3">
                <h2 className="font-semibold">{T.contact(first)}</h2>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label htmlFor="name">{T.name}</Label><Input id="name" name="name" required maxLength={120} autoComplete="name" /></div>
                  <div><Label htmlFor="store">{T.store}</Label><Input id="store" name="store" required maxLength={200} autoComplete="organization" /></div>
                </div>
                <div><Label htmlFor="phone">{T.phone}</Label><Input id="phone" name="phone" type="tel" maxLength={40} autoComplete="tel" /></div>
                <div><Label htmlFor="email">{T.mail}</Label><Input id="email" name="email" type="email" maxLength={200} autoComplete="email" /></div>
                <div><Label htmlFor="note">{T.note}</Label><Textarea id="note" name="note" rows={2} maxLength={1000} /></div>
                <label className="flex items-start gap-2 text-xs"><input type="checkbox" name="consent" className="mt-0.5" />{T.consent(card.display_name)}</label>
                <Button type="submit" className="w-full" disabled={busy}>{T.submit}</Button>
              </form>}
          {err && <p role="alert" className="mt-2 text-sm text-destructive">{err}</p>}
        </section>
        <p className="text-center text-xs text-sidebar-foreground/70">DealerIQ · dealeriq.co</p>
      </div>
    </main>
  );
}
