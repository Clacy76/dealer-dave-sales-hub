import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CheckCircle2, Keyboard, Phone, Send, Tag } from "lucide-react";
import { getSalesPublicCard, salesCardChat, submitSalesCardLead } from "@/lib/sales/card.functions";
import { BLACK_FRIDAY_CHECKOUT_READY, BLACK_FRIDAY_OFFER as O, blackFridayActive, cardInitials, SALES_CARD_TOKEN } from "@/lib/sales/card";
import { SalesCardVoice } from "@/components/sales/SalesCardVoice";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/meet_/$token/black-friday")({
  loader: ({ params }) => (SALES_CARD_TOKEN.test(params.token) ? getSalesPublicCard({ data: { token: params.token } }) : null),
  head: () => ({ meta: [{ title: "DealerIQ Black Friday Sale · $999/month" }, { name: "description", content: "DealerIQ Black Friday: $999/month (regular $1,499/month), sign-up fee waived." }, { name: "robots", content: "noindex" }] }),
  component: OfferPage,
});

type Lang = "en" | "es";
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
const C = {
  en: { badge: "Black Friday Sale", per: "/month", regular: `Regular ${usd(O.regularMonthly)}/month`, months: `for your first ${O.discountMonths} monthly bills with code ${O.code}`, ends: "Sign up by Mon, Nov 30, 2026, 11:59 PM Central", over: "The Black Friday offer ended November 30, 2026 at 11:59 PM Central. Talk to D.A.I.V.E. or call your rep about current pricing.", fee: "Sign-up fee waived", cta: `Sign Up for ${usd(O.monthly)}/month`, back: "Back to card", talk: "Questions? Talk to D.A.I.V.E. first", type: "Type instead", msg: "Message D.A.I.V.E.", send: "Send", you: "You",
    hello: `Hi! I'm D.A.I.V.E. With code ${O.code}, DealerIQ is ${usd(O.monthly)} a month for your first ${O.discountMonths} monthly bills, then ${usd(O.regularMonthly)}, and the sign-up fee is waived. What would you like to know?`,
    terms: `Terms: ${O.plan}, 1 store. ${usd(O.monthly)} per month for the first ${O.discountMonths} monthly bills (code ${O.code}: ${usd(O.regularMonthly - O.monthly)} off each), then ${usd(O.regularMonthly)} per month, billed monthly. Sign-up fee: $0 (waived). Offer ends Nov 30, 2026, 11:59 PM Central. Contract term, start date and taxes are set in your written DealerIQ agreement before any billing.`,
    signup: "Sign up", name: "Your name", store: "Dealership name", phone: "Phone", email: "Email", note: "Rooftops, best time to reach you, questions",
    consent: (r: string) => `I want to sign up for DealerIQ at ${usd(O.monthly)}/month with the sign-up fee waived, and I agree to share these details and my D.A.I.V.E. conversation with ${r} at DealerIQ to set up my account. Nothing is charged until I confirm billing.`,
    status: (r: string) => `Online payment isn't open yet, so nothing is charged here. ${r} will contact you to confirm billing at ${usd(O.monthly)}/month and set up your dealership account.`,
    done: (r: string) => `You're on the list at ${usd(O.monthly)}/month, sign-up fee waived. ${r} will contact you to confirm billing and set up your account.`,
    login: "Want a head start? Create your DealerIQ login", need: "Please check the box to continue.", ai: "D.A.I.V.E. is an AI assistant and can make mistakes; your rep confirms all terms." },
  es: { badge: "Venta de Black Friday", per: "/mes", regular: `Precio regular ${usd(O.regularMonthly)}/mes`, months: `en sus primeras ${O.discountMonths} facturas mensuales con el código ${O.code}`, ends: "Inscríbase antes del lun. 30 de nov. de 2026, 11:59 PM hora del Centro", over: "La oferta de Black Friday terminó el 30 de noviembre de 2026 a las 11:59 PM hora del Centro. Hable con D.A.I.V.E. o llame a su representante sobre precios actuales.", fee: "Sin cargo de inscripción", cta: `Inscribirse por ${usd(O.monthly)}/mes`, back: "Volver a la tarjeta", talk: "¿Preguntas? Hable primero con D.A.I.V.E.", type: "Escribir en su lugar", msg: "Mensaje para D.A.I.V.E.", send: "Enviar", you: "Usted",
    hello: `¡Hola! Soy D.A.I.V.E. Con el código ${O.code}, DealerIQ cuesta ${usd(O.monthly)} al mes durante sus primeras ${O.discountMonths} facturas, luego ${usd(O.regularMonthly)}, y no hay cargo de inscripción. ¿Qué le gustaría saber?`,
    terms: `Términos: ${O.plan}, 1 tienda. ${usd(O.monthly)} por mes durante las primeras ${O.discountMonths} facturas mensuales (código ${O.code}: ${usd(O.regularMonthly - O.monthly)} de descuento cada una), luego ${usd(O.regularMonthly)} por mes, facturado mensualmente. Cargo de inscripción: $0 (exonerado). La oferta termina el 30 de nov. de 2026, 11:59 PM hora del Centro. El plazo del contrato, la fecha de inicio y los impuestos se fijan en su acuerdo escrito con DealerIQ antes de cualquier cobro.`,
    signup: "Inscribirse", name: "Su nombre", store: "Nombre del concesionario", phone: "Teléfono", email: "Correo", note: "Sucursales, mejor hora para contactarle, preguntas",
    consent: (r: string) => `Quiero inscribirme en DealerIQ por ${usd(O.monthly)}/mes sin cargo de inscripción, y acepto compartir estos datos y mi conversación con D.A.I.V.E. con ${r} de DealerIQ para crear mi cuenta. No se cobra nada hasta que confirme la facturación.`,
    status: (r: string) => `El pago en línea aún no está disponible, así que aquí no se cobra nada. ${r} le contactará para confirmar la facturación de ${usd(O.monthly)}/mes y crear la cuenta de su concesionario.`,
    done: (r: string) => `Quedó registrado por ${usd(O.monthly)}/mes, sin cargo de inscripción. ${r} le contactará para confirmar la facturación y crear su cuenta.`,
    login: "¿Quiere adelantar? Cree su acceso a DealerIQ", need: "Marque la casilla para continuar.", ai: "D.A.I.V.E. es un asistente de IA y puede equivocarse; su representante confirma todos los términos." },
} as const;

function visitorId() { try { let v = localStorage.getItem("diq-meet-visitor"); if (!v) { v = crypto.randomUUID(); localStorage.setItem("diq-meet-visitor", v); } return v; } catch { return crypto.randomUUID(); } }

function OfferPage() {
  const card = Route.useLoaderData();
  const { token } = Route.useParams();
  const chat = useServerFn(salesCardChat), lead = useServerFn(submitSalesCardLead);
  const [lang, setLang] = useState<Lang>("en");
  const [msgs, setMsgs] = useState<{ role: "dave" | "customer"; body: string }[]>([]);
  const [typing, setTyping] = useState(false), [text, setText] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [sent, setSent] = useState(false);
  const visitor = useRef("");
  const signupRef = useRef<HTMLElement>(null);
  useEffect(() => { visitor.current = visitorId(); try { const s = localStorage.getItem("diq-meet-lang"); if (s === "es" || s === "en") setLang(s); } catch { /* optional */ } }, []);
  if (!card) return <main className="grid min-h-screen place-items-center bg-sidebar p-6 text-center text-sidebar-foreground"><div className="space-y-3"><BrandLogo className="mx-auto" /><p>This card isn't available.</p></div></main>;
  const active = blackFridayActive();
  const T = C[lang]; const first = card.display_name.split(" ")[0] ?? card.display_name;
  const goSignup = () => signupRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  function openText() { setTyping(true); setMsgs((m) => (m.length ? m : [{ role: "dave", body: T.hello }])); }
  async function send() {
    const m = text.trim(); if (!m || busy) return;
    setBusy(true); setErr(""); const next = [...msgs, { role: "customer" as const, body: m }]; setMsgs(next); setText("");
    const r = await chat({ data: { token, visitor: visitor.current, language: lang, history: msgs.slice(-16), message: m, campaign: "black-friday" } }).catch(() => ({ ok: false as const, error: T.ai }));
    if (r.ok) setMsgs([...next, { role: "dave", body: r.reply }]); else setErr(r.error);
    setBusy(false);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    if (!f.get("consent")) { setErr(T.need); return; }
    setBusy(true); setErr("");
    const transcript = msgs.map((m) => `${m.role === "dave" ? "D.A.I.V.E." : "Prospect"}: ${m.body}`).join("\n").slice(-2000);
    const r = await lead({ data: { token, visitor: visitor.current, campaign: "black-friday", name: String(f.get("name") ?? ""), store: String(f.get("store") ?? ""), phone: String(f.get("phone") ?? ""), email: String(f.get("email") ?? ""), message: [String(f.get("note") ?? "").trim(), transcript && `D.A.I.V.E. chat:\n${transcript}`].filter(Boolean).join("\n\n").slice(0, 2600), consent: true } }).catch(() => ({ ok: false as const, error: "Could not send. Please try again." }));
    setBusy(false); if (r.ok) setSent(true); else setErr(r.error);
  }
  function switchLang(l: Lang) { setLang(l); try { localStorage.setItem("diq-meet-lang", l); } catch { /* optional */ } }

  return (
    <main lang={lang} className="min-h-screen bg-sidebar px-4 pb-28 pt-6 text-sidebar-foreground">
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-between gap-2">
          <BrandLogo />
          <div role="group" aria-label="Language" className="mr-2 inline-flex shrink-0 overflow-hidden rounded-md border border-sidebar-border text-xs font-semibold sm:mr-0 sm:text-sm">
            {(["en", "es"] as const).map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => switchLang(l)} className={`min-h-10 px-2 sm:px-3 ${lang === l ? "bg-primary text-primary-foreground" : "hover:bg-sidebar-accent"}`}>{l === "en" ? "English" : "Español"}</button>)}
          </div>
        </div>
        <Link to="/meet/$token" params={{ token }} className="inline-flex min-h-10 items-center gap-2 text-sm underline"><ArrowLeft className="size-4" />{T.back}</Link>

        <section className="flex items-center gap-3 rounded-2xl bg-card p-4 text-card-foreground shadow-lg">
          {card.photo ? <img src={card.photo} alt={card.display_name} width={56} height={56} className="size-14 shrink-0 rounded-full object-cover" /> : <div aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-muted font-bold">{cardInitials(card.display_name)}</div>}
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">{card.display_name}</p>{card.title && <p className="truncate text-sm text-muted-foreground">{card.title}</p>}</div>
          {card.phone && <Button asChild size="icon" variant="outline" aria-label={`Call ${card.display_name}`}><a href={`tel:${card.phone.replace(/[^\d+]/g, "")}`}><Phone className="size-4" /></a></Button>}
        </section>

        <section aria-labelledby="bf" className="overflow-hidden rounded-2xl bg-card text-center text-card-foreground shadow-lg">
          <div className="bg-primary py-2 text-sm font-bold uppercase tracking-widest text-primary-foreground"><Tag className="mr-1 inline size-4" />{T.badge}</div>
          <div className="space-y-2 p-6">
            <h1 id="bf" className="font-display text-5xl font-extrabold" data-testid="bf-price">{usd(O.monthly)}<span className="text-xl font-semibold text-muted-foreground">{T.per}</span></h1>
            <p className="font-medium">{T.months}</p>
            <p className="text-muted-foreground"><s>{T.regular}</s></p>
            <p className="text-sm font-semibold">{T.ends}</p>
            <p className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-3 py-1 font-semibold"><CheckCircle2 className="size-4 text-accent" />{T.fee}</p>
            {active && <Button size="lg" className="mt-3 h-14 w-full text-lg" onClick={goSignup}>{T.cta}</Button>}
            <p className="text-left text-xs text-muted-foreground">{T.terms}</p>
          </div>
        </section>

        <section className="rounded-2xl bg-card p-5 text-card-foreground shadow-lg">
          <h2 className="mb-3 font-semibold">{T.talk}</h2>
          <SalesCardVoice token={token} visitor={() => visitor.current} lang={lang} vin={null} campaign="black-friday" onMessages={(f) => setMsgs(f)} onFallback={openText} />
          {msgs.length > 0 && <div aria-live="polite" className="mt-3 max-h-72 space-y-2 overflow-y-auto">{msgs.map((m, i) => <p key={i} className={`rounded-lg p-3 text-sm ${m.role === "dave" ? "bg-muted" : "ml-8 bg-primary/10"}`}><b>{m.role === "dave" ? "D.A.I.V.E." : T.you}: </b>{m.body}</p>)}{busy && !sent && <p role="status" className="text-sm text-muted-foreground">D.A.I.V.E. …</p>}</div>}
          {!typing ? <Button type="button" variant="outline" className="mt-3 min-h-11 w-full" onClick={openText}><Keyboard className="size-4" />{T.type}</Button>
            : <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}><Input aria-label={T.msg} placeholder={T.msg} maxLength={800} value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" size="icon" aria-label={T.send} disabled={busy || !text.trim()}><Send className="size-4" /></Button></form>}
          <p className="mt-2 text-xs text-muted-foreground">{T.ai}</p>
        </section>

        {!active ? <p role="status" className="rounded-2xl bg-card p-5 text-card-foreground shadow-lg">{T.over}</p> : <section ref={signupRef} id="signup" aria-labelledby="su" className="scroll-mt-4 rounded-2xl bg-card p-5 text-card-foreground shadow-lg">
          <h2 id="su" className="font-semibold">{T.signup} · {usd(O.monthly)}{T.per}</h2>
          {!BLACK_FRIDAY_CHECKOUT_READY && <p role="note" className="mt-2 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">{T.status(first)}</p>}
          {sent ? (
            <div role="status" className="mt-3 space-y-3"><p className="flex items-start gap-2 font-medium"><CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" />{T.done(first)}</p>
              <Button asChild variant="outline" className="w-full"><Link to="/auth" search={{ mode: "signup" }}>{T.login}</Link></Button></div>
          ) : (
            <form onSubmit={submit} className="mt-3 space-y-3">
              <div><Label htmlFor="name">{T.name}</Label><Input id="name" name="name" required maxLength={120} autoComplete="name" /></div>
              <div><Label htmlFor="store">{T.store}</Label><Input id="store" name="store" required maxLength={200} autoComplete="organization" /></div>
              <div className="grid grid-cols-2 gap-2"><div><Label htmlFor="phone">{T.phone}</Label><Input id="phone" name="phone" type="tel" required maxLength={40} autoComplete="tel" /></div><div><Label htmlFor="email">{T.email}</Label><Input id="email" name="email" type="email" required maxLength={200} autoComplete="email" /></div></div>
              <div><Label htmlFor="note">{T.note}</Label><Textarea id="note" name="note" rows={2} maxLength={600} /></div>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" className="mt-1 size-4" />{T.consent(card.display_name)}</label>
              <Button type="submit" size="lg" className="h-12 w-full" disabled={busy}>{T.cta}</Button>
            </form>
          )}
          {err && <p role="alert" className="mt-2 text-sm text-destructive">{err}</p>}
        </section>}
      </div>
      {!sent && active && <div className="fixed inset-x-0 bottom-0 border-t border-sidebar-border bg-sidebar/95 p-3 backdrop-blur"><Button size="lg" className="mx-auto flex h-12 w-full max-w-md text-base" onClick={goSignup}>{T.cta}</Button></div>}
    </main>
  );
}
