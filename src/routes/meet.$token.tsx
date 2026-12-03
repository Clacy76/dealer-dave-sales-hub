import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Tag, Phone, Mail, Contact, Keyboard, Send, CheckCircle2, Globe, ScanLine, X } from "lucide-react";
import { SalesCardVoice } from "@/components/sales/SalesCardVoice";
import { VinStep, type VinVehicle } from "@/components/consumer/VinStep";
import { getSalesPublicCard, salesCardChat, salesCardReadVin, submitSalesCardLead } from "@/lib/sales/card.functions";
import { BLACK_FRIDAY_OFFER, blackFridayActive, buildVCard, cardInitials, DEALERIQ_WEBSITE, salesCardGreeting, salesCardUrl, SALES_CARD_TOKEN } from "@/lib/sales/card";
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
  en: { site: "Visit DealerIQ Website", save: "Save contact", call: "Call", email: "Email", talk: "Talk to D.A.I.V.E. about DealerIQ", talkSub: "Ask how DealerIQ puts a salesperson on every car, 24/7.", contact: (n: string) => `Have ${n} contact me`, you: "You", send: "Send", msg: "Message D.A.I.V.E.", name: "Your name", store: "Dealership", phone: "Phone", mail: "Email", note: "Anything to add?", consent: (n: string) => `I agree to share this request${""} and my D.A.I.V.E. conversation with ${n} at DealerIQ so they can contact me about DealerIQ. No unrelated marketing or automatic texts.`, submit: "Send request", thanks: (n: string) => `Thanks! ${n} will reach out soon.`, ai: "D.A.I.V.E. is an AI assistant and can make mistakes. Pricing comes from your DealerIQ rep.", sample: "See a sample showroom (demo data)", unavailable: "This card isn't available.", type: "Type instead", tryCar: "Try it on one of your cars", tryCarSub: "Scan or type the VIN on one of your own cars and see how D.A.I.V.E. talks about it. Nothing is saved.", useCar: "Ask D.A.I.V.E. about this car", clearCar: "Remove car", demoFor: "Demo car" },
  es: { site: "Visitar el sitio web de DealerIQ", save: "Guardar contacto", call: "Llamar", email: "Correo", talk: "Hable con D.A.I.V.E. sobre DealerIQ", talkSub: "Pregunte cómo DealerIQ pone un vendedor en cada auto, 24/7.", contact: (n: string) => `Que ${n} me contacte`, you: "Usted", send: "Enviar", msg: "Mensaje para D.A.I.V.E.", name: "Su nombre", store: "Concesionario", phone: "Teléfono", mail: "Correo", note: "¿Algo más?", consent: (n: string) => `Acepto compartir esta solicitud y mi conversación con D.A.I.V.E. con ${n} de DealerIQ para que me contacte sobre DealerIQ. Sin publicidad ajena ni mensajes automáticos.`, submit: "Enviar solicitud", thanks: (n: string) => `¡Gracias! ${n} le contactará pronto.`, ai: "D.A.I.V.E. es un asistente de IA y puede equivocarse. Los precios los da su representante de DealerIQ.", sample: "Ver un showroom de muestra (datos de demostración)", unavailable: "Esta tarjeta no está disponible.", type: "Escribir en su lugar", tryCar: "Pruébelo con uno de sus autos", tryCarSub: "Escanee o escriba el VIN de uno de sus autos y vea cómo D.A.I.V.E. habla de él. No se guarda nada.", useCar: "Preguntar a D.A.I.V.E. sobre este auto", clearCar: "Quitar auto", demoFor: "Auto de demostración" },
} as const;

function visitorId() {
  try { let v = localStorage.getItem("diq-meet-visitor"); if (!v) { v = crypto.randomUUID(); localStorage.setItem("diq-meet-visitor", v); } return v; } catch { return crypto.randomUUID(); }
}

function MeetPage() {
  const card = Route.useLoaderData();
  const { token } = Route.useParams();
  const chat = useServerFn(salesCardChat);
  const lead = useServerFn(submitSalesCardLead);
  const readVin = useServerFn(salesCardReadVin);
  const [lang, setLang] = useState<Lang>("en");
  const [chatOpen, setChatOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [msgs, setMsgs] = useState<{ role: "dave" | "customer"; body: string }[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const visitor = useRef("");
  const [typing, setTyping] = useState(false);
  const [vinOpen, setVinOpen] = useState(false);
  const [demo, setDemo] = useState<VinVehicle | null>(null);
  useEffect(() => { visitor.current = visitorId(); try { const s = localStorage.getItem("diq-meet-lang"); if (s === "es" || s === "en") setLang(s); else if (navigator.language.toLowerCase().startsWith("es")) setLang("es"); } catch { /* optional */ } }, []);
  if (!card) return <main className="grid min-h-screen place-items-center bg-sidebar p-6 text-center text-sidebar-foreground"><div className="space-y-3"><BrandLogo className="mx-auto" /><p>{COPY.en.unavailable}</p></div></main>;
  const T = COPY[lang]; const first = card.display_name.split(" ")[0] ?? card.display_name;

  function switchLang(l: Lang) { setLang(l); try { localStorage.setItem("diq-meet-lang", l); } catch { /* optional */ } if (msgs.length <= 1 && chatOpen) setMsgs([{ role: "dave", body: salesCardGreeting(first, l) }]); }
  function saveContact() {
    const blob = new Blob([buildVCard(card!, salesCardUrl(token))], { type: "text/vcard;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${card!.display_name.replace(/[^\w]+/g, "-")}-DealerIQ.vcf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function pickDemoCar(v: VinVehicle) {
    setDemo(v); setVinOpen(false); setChatOpen(true);
    const name = [v.year, v.make, v.model, v.trim].filter(Boolean).join(" ") || v.vin;
    const body = lang === "es"
      ? `Datos decodificados del VIN por NHTSA: ${name}${v.body ? `, ${v.body}` : ""}${v.engine ? `, motor ${v.engine}` : ""}. No conozco opciones instaladas, millaje, condición, historial, precio ni capacidad exacta de remolque de este auto. Pregúnteme lo que diría a un comprador, o cuénteme qué necesita su cliente.`
      : `NHTSA VIN-decoded facts: ${name}${v.body ? `, ${v.body}` : ""}${v.engine ? `, ${v.engine} engine` : ""}. I don't know this car's installed options, mileage, condition, history, price or exact towing rating. Ask me how I'd present it to a shopper, or tell me what your customer needs.`;
    setMsgs((x) => [...(x.length ? x : [{ role: "dave" as const, body: salesCardGreeting(first, lang) }]), { role: "dave" as const, body: v.decoded ? body : (lang === "es" ? `VIN ${v.vin} sin datos verificados de NHTSA; no hablaré de este auto como hechos.` : `VIN ${v.vin} has no verified NHTSA details, so I won't treat it as facts.`) }]);
  }
  function openChat() { setChatOpen(true); if (!msgs.length) setMsgs([{ role: "dave", body: salesCardGreeting(first, lang) }]); }
  async function send() {
    const m = text.trim(); if (!m || busy) return;
    setBusy(true); setErr(""); const next = [...msgs, { role: "customer" as const, body: m }]; setMsgs(next); setText("");
    const r = await chat({ data: { token, visitor: visitor.current, language: lang, history: msgs.slice(-16), message: m, ...(demo?.decoded ? { vin: demo.vin } : {}) } }).catch(() => ({ ok: false as const, error: T.ai }));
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
          <div role="group" aria-label="Language" className="mr-2 inline-flex shrink-0 overflow-hidden rounded-md border border-sidebar-border text-xs font-semibold sm:mr-0 sm:text-sm">
            {(["en", "es"] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => switchLang(l)} className={`min-h-10 px-2 sm:px-3 ${lang === l ? "bg-primary text-primary-foreground" : "hover:bg-sidebar-accent"}`}>{l === "en" ? "English" : "Español"}</button>)}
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
            {(lang === "es" && card.bio_es ? card.bio_es : card.bio) && <p className="mt-3 text-sm">{lang === "es" && card.bio_es ? card.bio_es : card.bio}</p>}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Button variant="outline" onClick={saveContact} className="flex-col gap-1 py-6"><Contact className="size-5" /><span className="text-xs">{T.save}</span></Button>
              {card.phone ? <Button asChild variant="outline" className="flex-col gap-1 py-6"><a href={`tel:${card.phone.replace(/[^\d+]/g, "")}`}><Phone className="size-5" /><span className="text-xs">{T.call}</span></a></Button> : <span />}
              {card.email ? <Button asChild variant="outline" className="flex-col gap-1 py-6"><a href={`mailto:${card.email}`}><Mail className="size-5" /><span className="text-xs">{T.email}</span></a></Button> : <span />}
            </div>
            <Button asChild className="mt-3 h-12 w-full text-base"><a href={DEALERIQ_WEBSITE} target="_blank" rel="noopener noreferrer"><Globe className="mr-2 size-5" />{T.site}</a></Button>
          </div>
        </section>

        {blackFridayActive() && <Link to="/meet/$token/black-friday" params={{ token }} className="flex items-center gap-3 rounded-2xl bg-primary p-4 text-primary-foreground shadow-lg">
          <Tag className="size-8 shrink-0" />
          <span className="min-w-0 flex-1"><span className="block text-lg font-extrabold uppercase tracking-wide">{lang === "es" ? "Venta de Black Friday" : "Black Friday Sale"}</span><span className="block text-sm opacity-90">${BLACK_FRIDAY_OFFER.monthly}{lang === "es" ? `/mes por ${BLACK_FRIDAY_OFFER.discountMonths} meses · sin cargo de inscripción` : `/month for ${BLACK_FRIDAY_OFFER.discountMonths} months · sign-up fee waived`}</span></span>
          <span className="shrink-0 rounded-md bg-primary-foreground px-3 py-2 text-sm font-bold text-primary">{lang === "es" ? "Ver oferta" : "See offer"}</span>
        </Link>}

        <section className="rounded-2xl bg-card p-5 text-card-foreground shadow-lg">
          <h2 className="mb-3 font-semibold">{T.talk}</h2>
          {false && <SalesCardVoice token={token} visitor={() => visitor.current} lang={lang} vin={demo?.decoded ? demo?.vin ?? null : null} onMessages={(f) => { setChatOpen(true); setMsgs(f); }} onFallback={() => { setTyping(true); openChat(); }} />}
          {demo && <p className="mt-3 flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm"><span className="min-w-0 truncate"><b>{T.demoFor}:</b> {[demo.year, demo.make, demo.model].filter(Boolean).join(" ") || demo.vin}</span><Button type="button" size="sm" variant="ghost" onClick={() => setDemo(null)}><X className="size-4" />{T.clearCar}</Button></p>}
          {chatOpen && msgs.length > 0 && (
            <div aria-live="polite" className="mt-3 max-h-80 space-y-2 overflow-y-auto">
              {msgs.map((m, i) => <p key={i} className={`rounded-lg p-3 text-sm ${m.role === "dave" ? "bg-muted" : "ml-8 bg-primary/10"}`}><b>{m.role === "dave" ? "D.A.I.V.E." : T.you}: </b>{m.body}</p>)}
              {busy && <p className="text-sm text-muted-foreground" role="status">D.A.I.V.E. …</p>}
            </div>
          )}
          {!typing ? (
            <Button type="button" variant="outline" className="mt-3 min-h-11 w-full" onClick={() => { setTyping(true); openChat(); }}><Keyboard className="size-4" />{T.type}</Button>
          ) : (
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <Input aria-label={T.msg} placeholder={T.msg} maxLength={800} value={text} onChange={(e) => setText(e.target.value)} />
              <Button type="submit" size="icon" aria-label={T.send} disabled={busy || !text.trim()}><Send className="size-4" /></Button>
            </form>
          )}
          <p className="mt-3 text-xs text-muted-foreground">{T.ai} <a className="underline" href={SAMPLE_SHOWROOM_URL} target="_blank" rel="noreferrer">{T.sample}</a></p>
        </section>

        <section className="rounded-2xl bg-card p-5 text-card-foreground shadow-lg">
          {!vinOpen ? (
            <button type="button" onClick={() => setVinOpen(true)} className="flex w-full items-center gap-3 text-left">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground"><ScanLine className="size-6" /></span>
              <span><span className="block font-semibold">{T.tryCar}</span><span className="block text-sm text-muted-foreground">{T.tryCarSub}</span></span>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">{T.tryCar}</h2><Button type="button" size="sm" variant="ghost" onClick={() => setVinOpen(false)} aria-label="Close"><X className="size-4" /></Button></div>
              <p className="text-sm text-muted-foreground">{T.tryCarSub}</p>
              <VinStep signedIn={false} startLabel={T.useCar} onDone={pickDemoCar} readPlate={(image) => readVin({ data: { token, visitor: visitor.current, language: lang, image } }).catch(() => ({ vin: null, error: lang === "es" ? "No se pudo leer la foto. Escriba el VIN." : "Could not read the photo. Type the VIN instead." }))} />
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
