import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Pencil, Printer, UserPlus } from "lucide-react";
import { useAvatarUrl } from "@/lib/cards/avatar";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { SalesShell, type SalesCtx } from "@/components/sales/SalesShell";
import type { BadgePrintOptions } from "@/lib/sales/lanyard";
import { SalesCardEditor, LanyardSizePicker, BadgeSheetOptions, runBadgePrint, type SalesCardRow } from "@/components/sales/SalesCardEditor";
import { useAuth } from "@/lib/auth";
import { cardInitials, salesCardPath, type LanyardSizeId } from "@/lib/sales/card";

export const Route = createFileRoute("/_authenticated/sales_/cards")({
  head: () => pageMeta("Cards & Lanyards — DealerIQ Sales", "Your DealerIQ digital business card, permanent QR and printable lanyard badge."),
  component: () => <SalesShell>{(ctx) => <CardsPage ctx={ctx} />}</SalesShell>,
});

function CardsPage({ ctx }: { ctx: SalesCtx }) {
  const { user } = useAuth();
  const admin = useQuery({ queryKey: ["sales-card-admin", ctx.userId], queryFn: async () => !!(await supabase.rpc("diq_sales_card_admin", { _uid: ctx.userId })).data });
  return (
    <>
      <PageHeader title="My Digital Card" description="Dealership owners scan your badge, save your contact, call or email you, or talk to D.A.I.V.E. about DealerIQ. Contact requests land in your My Leads." />
      {admin.data && <p className="mb-3 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">This first form is <strong>your own</strong> card. To make a badge for someone else, use <strong>New person card</strong> under Team lanyard cards below.</p>}
      <SalesCardEditor key={ctx.userId} ownerId={ctx.userId} self fallbackEmail={user?.email ?? ""} />
      {admin.data && <TeamCards actorId={ctx.userId} />}
    </>
  );
}

type Roster = { user_id: string; email: string; role: string; staff_active: boolean; has_card: boolean };
function Thumb({ c }: { c: SalesCardRow }) {
  const url = useAvatarUrl(c.avatar_path);
  return url.data ? <img src={url.data} alt="" width={40} height={40} className="size-10 shrink-0 rounded-full object-cover" />
    : <div aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold text-muted-foreground">{cardInitials(c.display_name)}</div>;
}
/** Named roster: every saved card is its own record (by permanent card id); selecting one edits only that record. */
function TeamCards({ actorId }: { actorId: string }) {
  const roster = useQuery({ queryKey: ["diq-sales-card-roster"], queryFn: async () => { const r = await supabase.rpc("diq_sales_card_roster"); if (r.error) throw r.error; return (r.data ?? []) as Roster[]; } });
  const cards = useQuery({ queryKey: ["diq-sales-card-all"], queryFn: async () => { const r = await supabase.from("diq_sales_cards").select("*").order("display_name"); if (r.error) throw r.error; return (r.data ?? []) as SalesCardRow[]; } });
  const [sel, setSel] = useState<{ kind: "card"; id: string } | { kind: "new"; link: string | null; nonce: number } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [size, setSize] = useState<LanyardSizeId>("badge4x3");
  const [sheetOpts, setSheetOpts] = useState<BadgePrintOptions>({});
  const list = cards.data ?? [];
  const printable = list.filter((c) => c.active);
  const chosen = list.filter((c) => picked.has(c.user_id));
  const staffNoCard = (roster.data ?? []).filter((r) => r.staff_active && !list.some((c) => c.user_id === r.user_id));
  const email = (id: string) => roster.data?.find((r) => r.user_id === id)?.email;
  const selCard = sel?.kind === "card" ? list.find((c) => c.user_id === sel.id) : undefined;
  return (
    <section className="mt-8 space-y-3" aria-labelledby="team-cards">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="team-cards" className="text-lg font-semibold">Team lanyard cards ({list.length})</h2>
        <Button onClick={() => setSel({ kind: "new", link: null, nonce: Date.now() })}><UserPlus className="mr-1 size-4" />New person card</Button>
      </div>
      <p className="text-xs text-muted-foreground">Each person is a separate saved card with its own permanent QR. “New person card” never changes an existing card. Making a card never grants app access — use Team Access for that.</p>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
        <LanyardSizePicker value={size} onChange={setSize} />
        <Button variant="outline" disabled={!chosen.length} onClick={() => void runBadgePrint(chosen, size, sheetOpts)}><Printer className="mr-1 size-4" />Print selected ({chosen.length})</Button>
        <Button variant="outline" disabled={!printable.length} onClick={() => void runBadgePrint(printable, size, sheetOpts)}><Printer className="mr-1 size-4" />Print all live ({printable.length})</Button>
        <BadgeSheetOptions size={size} value={sheetOpts} onChange={setSheetOpts} />
      </div>
      {(roster.isError || cards.isError) && <p role="alert" className="text-destructive">Team list unavailable.</p>}
      {cards.isPending && <p role="status" className="text-muted-foreground">Loading cards…</p>}
      <ul className="divide-y rounded-xl border bg-card" aria-label="Saved lanyard cards">
        {list.map((c) => {
          const on = sel?.kind === "card" && sel.id === c.user_id;
          return <li key={c.user_id} aria-current={on ? "true" : undefined} className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 p-3 sm:flex ${on ? "bg-primary/10 ring-2 ring-primary ring-inset" : ""}`}>
            <input type="checkbox" aria-label={`Select ${c.display_name} for printing`} checked={picked.has(c.user_id)} onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(c.user_id); else n.delete(c.user_id); return n; })} className="size-4" />
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Thumb c={c} />
              <div className="min-w-0"><p className="truncate font-medium">{c.display_name}{on && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary-foreground">Editing</span>}</p>
                <p className="truncate text-xs text-muted-foreground">{c.title ?? "No title"} · {c.linked_user_id ? (c.linked_user_id === actorId ? "Your account" : `Account: ${email(c.linked_user_id) ?? "linked"}`) : c.managed_by === actorId ? "No app account · managed by you" : "No app account · admin-managed"}{!c.linked_user_id && (c.assigned_rep ? ` · Rep: ${email(c.assigned_rep) ?? "assigned"}` : " · ⚠ Needs rep link")} · {c.active ? "Live" : "Off"}</p></div>
            </div>
            <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1">
              <Button size="sm" variant={on ? "default" : "outline"} onClick={() => setSel(on ? null : { kind: "card", id: c.user_id })}><Pencil className="mr-1 size-4" />{on ? "Close" : "Edit"}</Button>
              <Button size="sm" variant="outline" asChild><a href={salesCardPath(c.token)} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 size-4" />Open</a></Button>
              <Button size="sm" variant="outline" onClick={() => void runBadgePrint([c], size, sheetOpts)}><Printer className="mr-1 size-4" />Print</Button>
            </div>
          </li>;
        })}
        {staffNoCard.map((r) => <li key={r.user_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
          <span className="min-w-0 truncate text-muted-foreground">{r.email} · Sales access, no card yet</span>
          <Button size="sm" variant="outline" onClick={() => setSel({ kind: "new", link: r.user_id, nonce: Date.now() })}>Create linked card</Button>
        </li>)}
        {cards.isSuccess && !list.length && !staffNoCard.length && <li className="p-3 text-sm text-muted-foreground">No cards yet. Click “New person card”.</li>}
      </ul>
      {sel && <div className="rounded-xl border-2 border-primary/40 p-3">
        <p className="mb-3 text-sm font-semibold" role="status">{sel.kind === "new" ? (sel.link ? `New card linked to ${email(sel.link) ?? "this account"}` : "New person card — saves as a separate record") : `Editing only: ${selCard?.display_name ?? "card"}`}</p>
        {sel.kind === "new"
          ? <SalesCardEditor key={`new-${sel.nonce}`} ownerId={`new-${sel.nonce}`} self={false} create={{ link: sel.link }} actorId={actorId} roster={list} canPhoto fallbackEmail={sel.link ? email(sel.link) ?? "" : ""} onSaved={(id) => setSel({ kind: "card", id })} />
          : <SalesCardEditor key={sel.id} ownerId={sel.id} self={sel.id === actorId} actorId={actorId} roster={list} canPhoto />}
      </div>}
    </section>
  );
}
