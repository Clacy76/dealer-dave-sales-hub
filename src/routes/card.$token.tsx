import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Phone, Mail, Globe, CheckCircle2, UserRound } from "lucide-react";
import { getPublicCard, submitCardLead } from "@/lib/cards/card.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {CardShoppingChat} from '@/components/dave/CardShoppingChat';
import { GuestVisit } from '@/components/traffic/GuestVisit';

export const Route = createFileRoute("/card/$token")({
  loader: ({ params }) => (/^[a-z0-9]{8,32}$/.test(params.token) ? getPublicCard({ data: { token: params.token } }) : null),
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.display_name} · ${loaderData.dealership_name}` : "Digital business card";
    const d = loaderData ? `Contact ${loaderData.display_name}${loaderData.title ? `, ${loaderData.title}` : ""} at ${loaderData.dealership_name}.` : "DealerIQ salesperson card.";
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }, { property: "og:type", content: "profile" }, { name: "twitter:card", content: "summary" }] };
  },
  component: CardPage,
});

function CardInner() {
  const card = Route.useLoaderData();
  const { token } = Route.useParams();
  const submit = useServerFn(submitCardLead);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [transcript,setTranscript]=useState('');
  if (!card) return <main className="grid min-h-screen place-items-center p-6 text-center"><p className="text-muted-foreground">This card isn't available.</p></main>;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!f.get("consent")) { setErr("Please agree to be contacted."); return; }
    setBusy(true); setErr(null);
    const r = await submit({ data: { token, first: String(f.get("first")), last: String(f.get("last") ?? ""), email: String(f.get("email") ?? ""), phone: String(f.get("phone") ?? ""), message: [String(f.get('message')??'').slice(0,140),transcript].filter(Boolean).join('\n').slice(0,1000), consent: true } }).catch(() => ({ ok: false as const, error: "Please check the form and try again." }));
    setBusy(false);
    if (r.ok) setSent(true); else setErr(r.error);
  }
  return (
    <main className="min-h-screen bg-muted/40 px-4 py-8">
      <div className="mx-auto max-w-md overflow-hidden rounded-2xl border bg-card shadow-lg">
        <div className="h-24 bg-sidebar" />
        <div className="-mt-12 px-6 pb-6 text-center">
          {card.photo ? <img src={card.photo} alt={card.display_name} width={96} height={96} className="mx-auto size-24 rounded-full border-4 border-card object-cover" />
            : <div className="mx-auto grid size-24 place-items-center rounded-full border-4 border-card bg-muted"><UserRound className="size-10 text-muted-foreground" /></div>}
          <h1 className="mt-3 font-display text-2xl font-bold">{card.display_name}</h1>
          {card.title && <p className="text-muted-foreground">{card.title}</p>}
          <p className="mt-1 font-medium text-primary">{card.dealership_name}</p>
          {card.bio && <p className="mt-3 text-sm">{card.bio}</p>}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {card.phone && <Button asChild variant="outline" size="sm"><a href={`tel:${card.phone}`}><Phone className="mr-1 size-4" />Call</a></Button>}
            {card.email && <Button asChild variant="outline" size="sm"><a href={`mailto:${card.email}`}><Mail className="mr-1 size-4" />Email</a></Button>}
            {card.dealership_website && /^https:\/\//.test(card.dealership_website) && <Button asChild variant="outline" size="sm"><a href={card.dealership_website} rel="noopener noreferrer" target="_blank"><Globe className="mr-1 size-4" />Website</a></Button>}
          </div>
        </div>
        <div className="border-t p-6">
          {sent ? (
            <p className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-5 text-primary" />Thanks! {card.display_name.split(" ")[0]} will reach out soon.</p>
          ) : (
            <form onSubmit={onSubmit} className="space-y-3">
              <h2 className="font-semibold">Ask {card.display_name.split(" ")[0]} to contact you</h2>
              <div className="grid grid-cols-2 gap-2">
                <div><Label htmlFor="first">First name</Label><Input id="first" name="first" required maxLength={80} /></div>
                <div><Label htmlFor="last">Last name</Label><Input id="last" name="last" maxLength={80} /></div>
              </div>
              <div><Label htmlFor="phone">Phone</Label><Input id="phone" name="phone" type="tel" maxLength={40} /></div>
              <div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" maxLength={200} /></div>
              <div><Label htmlFor="message">What are you looking for?</Label><Textarea id="message" name="message" maxLength={1000} rows={2} /></div>
              <label className="flex items-start gap-2 text-xs"><input type="checkbox" name="consent" className="mt-0.5" aria-label="I agree to be contacted" />I agree to share my request and the recent D.A.V.E. conversation with {card.display_name} at {card.dealership_name} for contact about this inquiry. No unrelated marketing or automatic texts.</label>
              {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Send"}</Button>
            </form>
          )}
        </div>
      </div>
      <CardShoppingChat token={token} dealer={card.dealership_name} salesperson={card.display_name} onTranscript={setTranscript}/>
    </main>
  );
}

/** Lanyard and card QR openings are counted for the store and credited to this salesperson; the card's own sign-up rules are unchanged. */
function CardPage() {
  const card = Route.useLoaderData();
  const { token } = Route.useParams();
  return card ? <GuestVisit source="lanyard_qr" token={token} dealer={card.dealership_name}><CardInner /></GuestVisit> : <CardInner />;
}
