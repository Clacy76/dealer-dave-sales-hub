import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Car, MessageCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { forgetRecentVisits, isStandalone, markInstalled, readRecentVisits, type RecentVisit } from "@/lib/consumer/handoff";
import { qrEntryPath } from '@/lib/consumer/qr-entry';

/** Cars this device scanned at dealerships. Links back to each dealer's own QR page; nothing here is sent to any dealer. */
export function RecentVisits() {
  const [visits, setVisits] = useState<RecentVisit[]>([]);
  useEffect(() => { if (isStandalone()) markInstalled(); setVisits(readRecentVisits()); }, []);
  if (!visits.length) return null;
  return <section aria-labelledby="recent-visits" className="mb-6 rounded-md border border-border bg-card p-4">
    <div className="flex items-center justify-between gap-2"><h2 id="recent-visits" className="font-display text-lg font-semibold">Recent dealership visits</h2>
      <Button type="button" variant="ghost" size="sm" onClick={() => { forgetRecentVisits(); setVisits([]); }}><Trash2 />Clear</Button></div>
    <ul className="mt-3 space-y-2">{visits.flatMap((v) => {
      let href:string;try{href=qrEntryPath({kind:v.kind??(v.token.length===32?'sign':'vehicle'),token:v.token,...(v.selected?{selected:v.selected}:{}),...(v.source?{source:v.source}:{})});}catch{return [];}
      return [<li key={v.token}><a href={href} className="flex items-center gap-3 rounded-md border border-border p-3 hover:bg-muted"><Car className="size-5 shrink-0 text-primary" /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{v.vehicle}</span><span className="block truncate text-xs text-muted-foreground">{v.dealer} · {new Date(v.at).toLocaleDateString()}</span></span></a></li>];
    })}</ul>
    <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground"><MessageCircle className="mt-0.5 size-4 shrink-0" />Saved conversations: <Link to="/my-chats" className="underline">My chats</Link>. Each dealership only sees what you chose to send it.</p>
  </section>;
}
