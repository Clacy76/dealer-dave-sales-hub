import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { SalesShell, type SalesCtx } from "@/components/sales/SalesShell";
import type { BadgePrintOptions } from "@/lib/sales/lanyard";
import { SalesCardEditor, LanyardSizePicker, BadgeSheetOptions, runBadgePrint, type SalesCardRow } from "@/components/sales/SalesCardEditor";
import { useAuth } from "@/lib/auth";
import type { LanyardSizeId } from "@/lib/sales/card";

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
      <SalesCardEditor ownerId={ctx.userId} self fallbackEmail={user?.email ?? ""} />
      {admin.data && <TeamCards />}
    </>
  );
}

type Roster = { user_id: string; email: string; role: string; staff_active: boolean; has_card: boolean };
function TeamCards() {
  const roster = useQuery({ queryKey: ["diq-sales-card-roster"], queryFn: async () => { const r = await supabase.rpc("diq_sales_card_roster"); if (r.error) throw r.error; return (r.data ?? []) as Roster[]; } });
  const cards = useQuery({ queryKey: ["diq-sales-card-all"], queryFn: async () => { const r = await supabase.from("diq_sales_cards").select("*"); if (r.error) throw r.error; return (r.data ?? []) as SalesCardRow[]; } });
  const [open, setOpen] = useState<string | null>(null);
  const [size, setSize] = useState<LanyardSizeId>("badge4x3");
  const [sheetOpts, setSheetOpts] = useState<BadgePrintOptions>({});
  const printable = (cards.data ?? []).filter((c) => c.active);
  return (
    <section className="mt-8 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Team cards (admin)</h2>
        <div className="flex items-center gap-2"><LanyardSizePicker value={size} onChange={setSize} />
          <Button variant="outline" disabled={!printable.length} onClick={() => void runBadgePrint(printable, size, sheetOpts)}><Printer className="mr-1 size-4" />Print all live badges ({printable.length})</Button></div>
        <BadgeSheetOptions size={size} value={sheetOpts} onChange={setSheetOpts} />
      </div>
      <p className="text-xs text-muted-foreground">Shows people who already have DealerIQ Sales access. Managing cards never grants access — use Team Access for that.</p>
      {roster.isError && <p role="alert" className="text-destructive">Team list unavailable.</p>}
      <ul className="divide-y rounded-xl border bg-card">
        {(roster.data ?? []).map((r) => {
          const c = cards.data?.find((x) => x.user_id === r.user_id);
          return <li key={r.user_id} className="p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-medium">{c?.display_name ?? r.email}</p><p className="text-xs text-muted-foreground">{r.email} · {r.role === "platform_admin" ? "Platform admin" : r.role === "manager" ? "Sales manager" : "Sales rep"}{!r.staff_active && " · access revoked"} · {c ? (c.active ? "Card live" : "Card off") : "No card yet"}</p></div>
              <Button size="sm" variant="outline" onClick={() => setOpen(open === r.user_id ? null : r.user_id)}>{open === r.user_id ? "Close" : c ? "Edit card" : "Create card"}</Button>
            </div>
            {open === r.user_id && <div className="mt-3"><SalesCardEditor ownerId={r.user_id} self={false} fallbackEmail={r.email} /></div>}
          </li>;
        })}
        {roster.data?.length === 0 && <li className="p-3 text-sm text-muted-foreground">No team members have Sales access yet.</li>}
      </ul>
    </section>
  );
}
