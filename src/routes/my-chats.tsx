import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ArrowLeft, Download, Mail, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { myShopperChats, emailMyShopperChat } from '@/lib/consumer/my-chats.functions';
import { downloadShopperTranscript, shopperTranscript } from '@/lib/dave/shopper-transcript';
import { ChatDeliveryChoice } from '@/components/consumer/ChatDeliveryChoice';
import { safeQrReturn, qrReturnLabel } from '@/lib/consumer/qr-return';

export const Route = createFileRoute("/my-chats")({
  validateSearch: z.object({ email: z.string().max(200).optional(), chatId:z.string().uuid().optional(), returnTo: z.unknown().optional().transform(value => safeQrReturn(value) ?? undefined) }),
  head: () => ({ meta: [
    { title: "My D.A.V.E. conversations — DealerIQ" }, { name: "description", content: "Sign in with your email to see your vehicle conversations with D.A.V.E." },
    { property: "og:title", content: "My D.A.V.E. conversations — DealerIQ" }, { property: "og:description", content: "Your saved vehicle chat transcripts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: MyChats,
});

function MyChats() {
  const { user, loading } = useAuth();
  const search = Route.useSearch();
  const returnTo = safeQrReturn(search.returnTo);
  const [returnLabel, setReturnLabel] = useState('vehicle or dealership');
  useEffect(() => { if (returnTo) setReturnLabel(qrReturnLabel(returnTo)); }, [returnTo]);
  const list = useServerFn(myShopperChats), deliver=useServerFn(emailMyShopperChat);
  const [email, setEmail] = useState(search.email ?? ""), [sentLink, setSentLink] = useState(false), [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(search.chatId??null),[delivery,setDelivery]=useState(''),[mailBusy,setMailBusy]=useState(false);
  const query=useQuery({queryKey:['my-shopper-chats',user?.id],queryFn:()=>list(),enabled:!loading&&!!user,retry:false});
  const chats=query.data??[];
  async function sendChatLink(chatId:string){setMailBusy(true);setDelivery('');try{const result=await deliver({data:{chatId,requestId:crypto.randomUUID()}});setDelivery(result.sent?'Your conversation link was sent to your verified email.':'Email delivery is unavailable for this address. Your transcript is still available here.');}catch{setDelivery('The email could not be sent. You can still download your transcript.');}finally{setMailBusy(false);}}

  async function sendLink(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const returnQuery = returnTo ? `?${new URLSearchParams({ returnTo }).toString()}` : '';
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/my-chats${returnQuery}` } });
    if (error) setErr("We couldn't send the sign-in link. Check the email and try again."); else setSentLink(true);
  }

  return <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-8">
    <p className="font-display text-lg font-extrabold">Dealer<span className="text-primary">IQ</span></p>
    <h1 className="mt-6 font-display text-2xl font-bold">My D.A.V.E. conversations</h1>
    {returnTo && <Button asChild variant="outline" className="mt-4 h-auto min-h-11 w-full justify-start whitespace-normal py-3 text-left"><Link to={returnTo}><ArrowLeft /><span>Back to {returnLabel}</span></Link></Button>}
    {user&&<ChatDeliveryChoice scope={`${user.id}:app`} />}
    {loading ? <p className="mt-4 text-sm text-muted-foreground">Loading…</p> : !user ? (
      sentLink ? <p role="status" className="mt-4 rounded-md border border-border bg-card p-4 text-sm">Check {email} for a sign-in link. Open it on this phone to see your conversations. No password needed.</p> :
      <form className="mt-4 space-y-3" onSubmit={sendLink}>
        <p className="text-sm text-muted-foreground">Verify your email to see conversations already linked to your account. Older anonymous conversations are not attached automatically.</p>
        <label className="block text-sm">Email<Input type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <Button type="submit" className="w-full"><Mail className="size-4" />Email me a sign-in link</Button>
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      </form>
    ) : query.isPending ? <p className="mt-4 text-sm text-muted-foreground">Loading your conversations…</p> : query.error ? <p role="alert" className="mt-4 text-sm text-destructive">Verify your email to load your saved chats, or try again later.</p> : chats.length === 0 ? (
      <p className="mt-4 text-sm text-muted-foreground">No account-linked conversations yet. Verified QR chat setup is pending; older anonymous sessions remain separate. No dealership contact request is required to view an account-linked chat.</p>
    ) : <ul className="mt-4 space-y-3">{chats.map((c) => <li key={c.id} className="rounded-md border border-border bg-card p-4">
      <Button variant="ghost" className="flex h-auto w-full items-start justify-start gap-3 whitespace-normal text-left" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
        <MessageCircle className="mt-0.5 size-5 text-primary" /><span><span className="block font-semibold">{c.vehicle_title}</span><span className="text-xs text-muted-foreground">{c.dealer_name} · {new Date(c.created_at).toLocaleString()}</span></span></Button>
      {open === c.id && <div className="mt-3 space-y-2">{c.transcript.map((m, i) => <div key={i} className={`rounded-md p-2 text-sm ${m.role === "dave" ? "bg-muted" : "ml-6 bg-primary/10"}`}><p className="text-xs font-bold text-primary">{m.role === "dave" ? "D.A.V.E." : "You"}</p><p>{m.body}</p></div>)}</div>}
      {open===c.id&&<div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void downloadShopperTranscript(shopperTranscript(c.transcript,c.vehicle_title,'en')).catch(()=>setDelivery('Download failed. Please try again.'))}><Download/>Download transcript</Button><Button variant="outline" disabled={mailBusy} onClick={()=>void sendChatLink(c.id)}><Mail/>Email my chat link</Button></div>}
    </li>)}</ul>}
    {delivery&&<p role="status" className="mt-4 text-sm">{delivery}</p>}
    <p className="mt-8 text-xs text-muted-foreground">Your conversations are visible to you and to the dealership you contacted. <Link to="/take-dave" className="underline">Take D.A.V.E. With You</Link> · <Link to="/my-garage" className="underline">My Garage</Link></p>
  </main>;
}
