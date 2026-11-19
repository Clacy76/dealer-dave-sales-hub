import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { Mail, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { claimVehicleChats } from "@/lib/dave/vehicle-chat.functions";
import { readChatSecrets } from "@/lib/dave/vehicle-chat-storage";

export const Route = createFileRoute("/my-chats")({
  validateSearch: z.object({ email: z.string().max(200).optional() }),
  head: () => ({ meta: [
    { title: "My D.A.I.V.E. conversations — DealerIQ" }, { name: "description", content: "Sign in with your email to see your vehicle conversations with D.A.I.V.E." },
    { property: "og:title", content: "My D.A.I.V.E. conversations — DealerIQ" }, { property: "og:description", content: "Your saved vehicle chat transcripts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: MyChats,
});

type Chat = { id: string; vehicle_title: string; dealer_name: string; created_at: string; transcript: { role: string; body: string }[] };

function MyChats() {
  const { user, loading } = useAuth();
  const search = Route.useSearch();
  const claim = useServerFn(claimVehicleChats);
  const [email, setEmail] = useState(search.email ?? ""), [sentLink, setSentLink] = useState(false), [err, setErr] = useState("");
  const [chats, setChats] = useState<Chat[] | null>(null), [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      await claim({ data: { secrets: readChatSecrets() } }).catch(() => null);
      const { data } = await supabase.from("vehicle_chats").select("id, vehicle_title, dealer_name, created_at, transcript").eq("consumer_user_id", user.id).order("created_at", { ascending: false }).limit(50);
      setChats((data ?? []) as unknown as Chat[]);
    })();
  }, [user]);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/my-chats` } });
    if (error) setErr("We couldn't send the sign-in link. Check the email and try again."); else setSentLink(true);
  }

  return <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-8">
    <p className="font-display text-lg font-extrabold">Dealer<span className="text-primary">IQ</span></p>
    <h1 className="mt-6 font-display text-2xl font-bold">My D.A.I.V.E. conversations</h1>
    {loading ? <p className="mt-4 text-sm text-muted-foreground">Loading…</p> : !user ? (
      sentLink ? <p role="status" className="mt-4 rounded-md border border-border bg-card p-4 text-sm">Check {email} for a sign-in link. Open it on this phone to see your conversations. No password needed.</p> :
      <form className="mt-4 space-y-3" onSubmit={sendLink}>
        <p className="text-sm text-muted-foreground">Enter the email you gave D.A.I.V.E. We'll send a one-time sign-in link that creates your account. Only chats you sent to the team with this same email appear.</p>
        <label className="block text-sm">Email<Input type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <Button type="submit" className="w-full"><Mail className="size-4" />Email me a sign-in link</Button>
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      </form>
    ) : chats === null ? <p className="mt-4 text-sm text-muted-foreground">Loading your conversations…</p> : chats.length === 0 ? (
      <p className="mt-4 text-sm text-muted-foreground">No conversations yet. Scan a vehicle QR code, chat with D.A.I.V.E. and send your details to the team using {user.email}. Then come back here on the same phone.</p>
    ) : <ul className="mt-4 space-y-3">{chats.map((c) => <li key={c.id} className="rounded-md border border-border bg-card p-4">
      <button className="flex w-full items-start gap-3 text-left" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
        <MessageCircle className="mt-0.5 size-5 text-primary" /><span><span className="block font-semibold">{c.vehicle_title}</span><span className="text-xs text-muted-foreground">{c.dealer_name} · {new Date(c.created_at).toLocaleString()}</span></span></button>
      {open === c.id && <div className="mt-3 space-y-2">{c.transcript.map((m, i) => <div key={i} className={`rounded-md p-2 text-sm ${m.role === "dave" ? "bg-muted" : "ml-6 bg-primary/10"}`}><p className="text-xs font-bold text-primary">{m.role === "dave" ? "D.A.I.V.E." : "You"}</p><p>{m.body}</p></div>)}</div>}
    </li>)}</ul>}
    <p className="mt-8 text-xs text-muted-foreground">Your conversations are visible to you and to the dealership you contacted. <Link to="/take-dave" className="underline">Take D.A.I.V.E. With You</Link></p>
  </main>;
}
