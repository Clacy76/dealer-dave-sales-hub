import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronsDownUp, ChevronsUpDown, Crosshair, LayoutGrid, Settings2, ShieldCheck, AlertOctagon, Clock, Info, CheckCircle2, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CollapsiblePanel, usePanelPrefs } from "@/components/dashboard/CollapsiblePanel";
import { layoutKey, move, readLayout, type FocusItem, type Layout, type Urgency } from "@/lib/crm/focus";
import { cn } from "@/lib/utils";

export const MAIN_CARDS = ["leads", "today", "spotlight", "deals", "activity", "hs36"];
export const SIDE_CARDS = ["assistant", "marketing", "numbers", "training"];
export const CARD_LABELS: Record<string, string> = {
  leads: "My leads", today: "Tasks, appointments & messages", spotlight: "Customer & Vehicle Spotlight", deals: "Active deals",
  activity: "My recent activity", hs36: "HarborShield enrollments", assistant: "My AI Assistant", marketing: "AI Marketing Studio",
  numbers: "My numbers", training: "My Training",
};

/** Per-user saved card order + landing layout (Focus vs full) + current focus toggle, stored on this device. */
export function useMyDayLayout(userId: string) {
  const [layout, setLayout] = useState<Layout>({ landing: "focus", main: MAIN_CARDS, side: SIDE_CARDS });
  const [focus, setFocus] = useState(true);
  useEffect(() => { const l = readLayout(localStorage.getItem(layoutKey(userId)), MAIN_CARDS, SIDE_CARDS); setLayout(l); setFocus(l.landing === "focus"); }, [userId]);
  const saveLayout = (l: Layout) => { setLayout(l); localStorage.setItem(layoutKey(userId), JSON.stringify(l)); };
  return { layout, saveLayout, focus, setFocus };
}

const btn = "min-h-11";
export function DashboardToolbar({ focus, setFocus, layout, setLayout, labels }: { focus: boolean; setFocus: (f: boolean) => void; layout: Layout; setLayout: (l: Layout) => void; labels: Record<string, string> }) {
  const ctx = usePanelPrefs();
  return (
    <div role="toolbar" aria-label="Dashboard view" className="mb-4 flex flex-wrap items-center gap-2">
      <Button variant={focus ? "default" : "outline"} className={btn} aria-pressed={focus} onClick={() => setFocus(!focus)}>
        <Crosshair className="size-4" />{focus ? "Focus Mode on" : "Focus Mode"}
      </Button>
      {!focus && <>
        <Button variant="outline" className={btn} onClick={() => ctx?.setAll(true)}><ChevronsUpDown className="size-4" />Expand all</Button>
        <Button variant="outline" className={btn} onClick={() => ctx?.setAll(false)}><ChevronsDownUp className="size-4" />Collapse all</Button>
      </>}
      <Popover>
        <PopoverTrigger asChild><Button variant="ghost" className={cn(btn, "ml-auto")}><Settings2 className="size-4" />Customize</Button></PopoverTrigger>
        <PopoverContent align="end" className="w-80">
          <fieldset>
            <legend className="text-sm font-bold">Open My Day in</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["focus", "full"] as const).map((v) => (
                <label key={v} className={cn("flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border text-sm font-semibold", layout.landing === v && "border-primary bg-primary/10 text-primary")}>
                  <input type="radio" name="landing" className="sr-only" checked={layout.landing === v} onChange={() => setLayout({ ...layout, landing: v })} />
                  {v === "focus" ? <><Crosshair className="size-4" />Focus</> : <><LayoutGrid className="size-4" />Full</>}
                </label>
              ))}
            </div>
          </fieldset>
          {(["main", "side"] as const).map((col) => (
            <div key={col} className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{col === "main" ? "Main column" : "Side column"} order</p>
              <ol className="mt-1 space-y-1">
                {layout[col].map((id, i) => (
                  <li key={id} className="flex items-center gap-1 rounded-md bg-muted/50 pl-2 text-sm">
                    <span className="flex-1 truncate">{labels[id]}</span>
                    <Button size="icon" variant="ghost" className="size-11" disabled={i === 0} aria-label={`Move ${labels[id]} up`} onClick={() => setLayout({ ...layout, [col]: move(layout[col], id, -1) })}><ArrowUp className="size-4" /></Button>
                    <Button size="icon" variant="ghost" className="size-11" disabled={i === layout[col].length - 1} aria-label={`Move ${labels[id]} down`} onClick={() => setLayout({ ...layout, [col]: move(layout[col], id, 1) })}><ArrowDown className="size-4" /></Button>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <p className="mt-3 text-xs text-muted-foreground">Saved for you on this device. Urgent handoffs and alerts always stay on top.</p>
        </PopoverContent>
      </Popover>
    </div>
  );
}

const URG: Record<Urgency, { icon: typeof Info; cls: string; label: string }> = {
  overdue: { icon: AlertOctagon, cls: "border-destructive/50 bg-destructive/10 text-destructive", label: "Overdue" },
  due: { icon: Clock, cls: "border-kpi-amber/50 bg-kpi-amber/10 text-kpi-amber", label: "Due now" },
  info: { icon: Info, cls: "border-kpi-blue/40 bg-kpi-blue/10 text-kpi-blue", label: "FYI" },
  done: { icon: CheckCircle2, cls: "border-kpi-green/40 bg-kpi-green/10 text-kpi-green", label: "Done" },
};

/** One prioritized next action, with the rest of the queue as small chips. Counts come from the page's scoped queries. */
export function WhatNeedsMeNow({ items, onGo }: { items: FocusItem[]; onGo: (target: string) => void }) {
  const top = items[0]!; const rest = items.slice(1); const u = URG[top.urgency]; const Icon = u.icon;
  return (
    <section aria-labelledby="needs-me-now" className="mb-5 rounded-2xl border bg-card p-5 shadow-card">
      <h2 id="needs-me-now" className="text-xs font-bold uppercase tracking-widest text-muted-foreground">What needs me now?</h2>
      <div className={cn("mt-3 flex flex-wrap items-center gap-4 rounded-xl border-2 p-4", u.cls)}>
        <Icon className="size-8 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wide">{u.label}</p>
          <p className="font-display text-xl font-extrabold text-foreground">{top.title}</p>
          <p className="text-sm text-muted-foreground">{top.detail}</p>
        </div>
        <Button className="min-h-11" onClick={() => onGo(top.target)}>Go <ArrowRight className="size-4" /></Button>
      </div>
      {rest.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Then">
          {rest.map((it) => { const r = URG[it.urgency]; return (
            <li key={it.key}><button type="button" onClick={() => onGo(it.target)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-xs font-semibold", r.cls)}>
              <span className="sr-only">{r.label}: </span>{it.detail}</button></li>); })}
        </ul>
      )}
    </section>
  );
}

/** Salesperson's own HarborShield invitations (RLS: inviter, assigned rep or manager). Counts only. */
export function Hs36Mine({ dealershipId, me }: { dealershipId: string; me: string }) {
  const q = useQuery({
    queryKey: ["hs36-mine", dealershipId, me],
    queryFn: async () => {
      const { data, error } = await supabase.from("hs36_invitations").select("status").eq("dealership_id", dealershipId).eq("invited_by", me);
      if (error) throw error; return data ?? [];
    },
  });
  const c = (st: string) => (q.data ?? []).filter((r) => r.status === st).length;
  const total = q.data?.length ?? 0;
  return (
    <CollapsiblePanel id="hs36-mine" title="HarborShield enrollments" icon={<ShieldCheck className="size-4" />} tone="teal" defaultOpen={false}
      summary={q.isLoading ? "Loading…" : total ? `${total} invited by you · ${c("accepted")} accepted` : "No gifts sent yet — use Gift HarborShield on a sold customer"}>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["Invited", "invited"], ["Accepted", "accepted"], ["Declined", "declined"], ["Expired", "expired"]] as const).map(([l, st]) => (
          <div key={st} className="rounded-lg bg-muted/50 p-3"><dt className="text-xs text-muted-foreground">{l}</dt><dd className="font-display text-2xl font-bold">{c(st)}</dd></div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">Accepting a gift is not marketing consent. Send new gifts from a sold customer's profile or the delivery checklist.</p>
    </CollapsiblePanel>
  );
}
