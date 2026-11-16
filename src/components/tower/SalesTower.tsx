import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bot, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { teamQuery } from "@/lib/queries";
import { customerName } from "@/lib/crm/queries";
import { isManager } from "@/lib/modules";
import { tally, markGlyph, fmtUnits } from "@/lib/tower/tally";
import { Spotlight } from "@/components/crm/Spotlight";
import { AskAssistantButton } from "@/components/assistant/AssistantDock";
import type { DealershipRole } from "@/lib/modules";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TAG = ["tag-red", "tag-blue", "tag-green", "tag-yellow"];
const when = (s: string) => new Date(s).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Optional "Sales Tower" dashboard. Every read runs under RLS as the signed-in user; salespeople are additionally filtered to their own records. */
export function SalesTower({ dealershipId, dealershipName, roles, me, scope }: { dealershipId: string; dealershipName: string; roles: DealershipRole[]; me: string; scope: "c" | "d" }) {
  const manager = isManager(roles);
  const [open, setOpen] = useState<string | null>(null);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const boardRef = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);
  const team = useQuery({ ...teamQuery(dealershipId), enabled: manager });
  const q = useQuery({
    queryKey: ["sales-tower", dealershipId, me, manager, year],
    queryFn: async () => {
      const mine = <T extends { eq: (c: string, v: string) => T }>(b: T, col: string) => (manager ? b : b.eq(col, me));
      const now = new Date();
      const [appts, tasks, leads, sold, cars] = await Promise.all([
        mine(supabase.from("appointments").select("id, kind, starts_at, customer_id, customers(first_name, last_name)").eq("dealership_id", dealershipId).eq("status", "scheduled").gte("starts_at", new Date(now.getTime() - 3600000).toISOString()).order("starts_at").limit(12), "assigned_to"),
        mine(supabase.from("sales_tasks").select("id, title, due_at, customer_id, customers(first_name, last_name)").eq("dealership_id", dealershipId).eq("status", "open").order("due_at").limit(12), "assigned_to"),
        mine(supabase.from("customers").select("id, first_name, last_name, status").eq("dealership_id", dealershipId).not("status", "in", "(sold,lost)").order("created_at", { ascending: false }).limit(20), "assigned_to"),
        mine(supabase.from("customers").select("id, first_name, last_name, assigned_to, updated_at").eq("dealership_id", dealershipId).eq("status", "sold").gte("updated_at", `${year}-01-01`).lt("updated_at", `${year + 1}-01-01`).limit(2000), "assigned_to"),
        supabase.from("vehicles").select("id, year, make, model, stock_number, created_at").eq("dealership_id", dealershipId).eq("status", "available").is("missing_since", null).order("created_at").limit(8),
      ]);
      for (const r of [appts, tasks, leads, sold, cars]) if (r.error) throw r.error;
      return { appts: appts.data ?? [], tasks: tasks.data ?? [], leads: leads.data ?? [], sold: sold.data ?? [], cars: cars.data ?? [] };
    },
  });
  useLayoutEffect(() => { if (!open && boardRef.current) boardRef.current.scrollTop = scroll.current; }, [open]);
  const openCustomer = (id: string | null) => { if (!id) return; if (boardRef.current) scroll.current = boardRef.current.scrollTop; setOpen(id); };

  const d = q.data;
  const t = tally((d?.sold ?? []).map((c) => ({ id: c.id, date: c.updated_at, credited: c.assigned_to ? [c.assigned_to] : [] })), year);
  const soldName = new Map((d?.sold ?? []).map((c) => [c.id, customerName(c)]));
  const people = manager ? (team.data ?? []).filter((m) => m.active && (t.byPerson.has(m.user_id) || m.role === "consultant" || m.role === "sales_manager")).map((m) => ({ id: m.user_id, name: m.profile?.full_name || m.profile?.email || "Team member" })) : [{ id: me, name: "Me" }];
  const uniq = [...new Map(people.map((p) => [p.id, p])).values()];
  const nowIso = new Date().toISOString();
  const today = d?.appts.filter((a) => a.starts_at.slice(0, 10) === nowIso.slice(0, 10)).length;
  const due = d?.tasks.filter((x) => x.due_at <= nowIso).length;
  const myTotal = t.byPerson.get(me)?.total ?? 0;
  const metrics = [
    { k: manager ? `Store delivered ${year}` : `My delivered ${year}`, v: d ? fmtUnits(manager ? t.store : myTotal) : "—" },
    { k: "Appointments today", v: today ?? "—" },
    { k: "Follow-ups due", v: due ?? "—" },
    { k: "Goal", v: "Not set", note: "No goal data saved yet" },
  ];

  return (
    <div className="sales-tower rounded-2xl p-3 sm:p-5">
      <header className="tower-leather mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
        <div><p className="text-sm font-semibold tracking-wide tower-muted">{dealershipName}</p><h2 className="font-display text-2xl font-bold">{manager ? "The Sales Tower" : "My Sales Desk"}</h2></div>
        <label className="flex items-center gap-2 text-sm font-semibold">Year
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-10 rounded-md border border-input bg-background px-2 text-foreground">
            {[0, 1, 2].map((n) => { const y = new Date().getFullYear() - n; return <option key={y} value={y}>{y}</option>; })}
          </select>
        </label>
      </header>
      {q.error && <p role="alert" className="mb-3 rounded-md bg-background p-3 text-destructive">Couldn't load the board. Refresh to try again.</p>}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((m) => <div key={m.k} className="tower-chrome rounded-xl p-3"><p className="text-sm font-semibold">{m.k}</p><p className="font-display text-3xl font-bold">{m.v}</p>{m.note && <p className="text-xs font-medium">{m.note}</p>}</div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4 min-w-0">
          <section className="tower-board-frame rounded-xl p-2" aria-label={open ? "Customer workspace" : "Sales board"}>
            <div className="tower-board rounded-md">
              {open ? (
                <div className="p-3">
                  <button type="button" onClick={() => setOpen(null)} className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-md border border-input bg-background px-3 font-semibold text-foreground"><ArrowLeft className="size-4" />Back to Dashboard</button>
                  <Spotlight dealershipId={dealershipId} customerId={open} me={me} />
                </div>
              ) : (
                <div ref={boardRef} className="max-h-[560px] overflow-auto p-3">
                  <table className="w-full min-w-[760px] border-collapse text-sm">
                    <thead><tr><th className="p-2 text-left">Salesperson</th>{MONTHS.map((m) => <th key={m} className="p-1 text-center">{m}</th>)}<th className="p-2">Total</th><th className="p-2">Goal</th></tr></thead>
                    <tbody>
                      {uniq.map((p) => { const row = t.byPerson.get(p.id); return (
                        <tr key={p.id} className="border-t tower-line">
                          <td className="p-2 font-semibold">{p.name}</td>
                          {MONTHS.map((_, i) => <td key={i} className="p-1 text-center align-top">{(row?.months[i] ?? []).map((mk) => <button key={mk.deliveryId} type="button" onClick={() => openCustomer(mk.deliveryId)} title={`Open ${soldName.get(mk.deliveryId) ?? "customer"}`} className="tower-marker mx-0.5 font-display text-lg font-bold">{markGlyph(mk.share)}</button>)}</td>)}
                          <td className="p-2 text-center font-display text-lg font-bold">{fmtUnits(row?.total ?? 0)}</td>
                          <td className="p-2 text-center text-xs font-medium">Not set</td>
                        </tr>); })}
                      {manager && <tr className="border-t-2 tower-line"><td className="p-2 font-bold">Store</td>{t.storeMonths.map((n, i) => <td key={i} className="p-1 text-center font-bold">{n || ""}</td>)}<td className="p-2 text-center font-display text-lg font-bold">{t.store}</td><td /></tr>}
                    </tbody>
                  </table>
                  {d && !d.sold.length && <p className="mt-3 font-medium">No customers marked sold in {year} yet.</p>}
                  <p className="mt-3 text-xs font-medium">X = delivered unit (customer marked sold, credited to the assigned salesperson, dated by last update). / = half split; splits aren't recorded in DealerIQ yet, so none appear.</p>
                </div>
              )}
              <div className="tower-tray mx-6 h-3 rounded-b-md" aria-hidden />
            </div>
          </section>
          <section className="tower-paper rounded-xl p-4" aria-label="Follow-up desk">
            <h3 className="font-display text-xl font-bold">Follow-up desk</h3>
            {d && !d.tasks.length && <p className="mt-2 font-medium">No open follow-ups.</p>}
            <ul className="mt-2">{d?.tasks.map((x) => <li key={x.id} className="tower-ruled flex flex-wrap justify-between gap-2 py-2"><button type="button" disabled={!x.customer_id} onClick={() => openCustomer(x.customer_id)} className="text-left font-semibold underline-offset-2 hover:underline">{x.customers ? customerName(x.customers) : x.title}</button><span className="font-medium">{x.title} · {when(x.due_at)}</span></li>)}</ul>
          </section>
        </div>
        <aside className="space-y-4">
          <section className="tower-book rounded-xl p-4" aria-label="Appointment book">
            <h3 className="font-display text-xl font-bold">Appointment book</h3>
            {d && !d.appts.length && <p className="mt-2 font-medium">No upcoming appointments.</p>}
            <ul className="mt-2 space-y-2">{d?.appts.map((a) => <li key={a.id}><button type="button" onClick={() => openCustomer(a.customer_id)} className="w-full text-left"><span className="block font-semibold">{a.customers ? customerName(a.customers) : "Customer"}</span><span className="text-sm font-medium">{a.kind.replace(/_/g, " ")} · {when(a.starts_at)}</span></button></li>)}</ul>
          </section>
          <section className="tower-paper rounded-xl p-4" aria-label="Customers">
            <h3 className="font-display text-xl font-bold">{manager ? "Open customers" : "My customers"}</h3>
            {d && !d.leads.length && <p className="mt-2 font-medium">No open customers.</p>}
            <ul className="mt-2">{d?.leads.map((c) => <li key={c.id} className="tower-ruled py-1.5"><button type="button" onClick={() => openCustomer(c.id)} className="font-semibold hover:underline">{customerName(c)}</button> <span className="text-sm font-medium">· {c.status.replace(/_/g, " ")}</span></li>)}</ul>
          </section>
          <section className="tower-chrome rounded-xl p-4" aria-label="Ask assistant">
            <p className="flex items-center gap-2 font-display text-lg font-bold"><Bot className="size-5" />Intercom</p>
            <div className="mt-2"><AskAssistantButton focus={open ? { type: "lead", id: open } : { type: "general" }} /></div>
          </section>
        </aside>
      </div>
      <section className="mt-4" aria-label="Inventory opportunities">
        <h3 className="mb-2 font-display text-xl font-bold tower-heading">Key board · longest on lot</h3>
        {d && !d.cars.length && <p className="font-medium tower-heading">No available vehicles.</p>}
        <div className="flex flex-wrap gap-3">{d?.cars.map((v, i) => (
          <Link key={v.id} to={scope === "d" ? "/d/$dealershipId/inventory/$vehicleId" : "/c/$dealershipId/inventory"} params={{ dealershipId, vehicleId: v.id }} className={`tower-tag ${TAG[i % 4]} flex min-h-11 items-center gap-2 rounded-md px-3 py-2 font-semibold`}>
            <KeyRound className="size-4" aria-hidden />{[v.year, v.make, v.model].filter(Boolean).join(" ")}{v.stock_number ? ` · #${v.stock_number}` : ""}
          </Link>))}</div>
      </section>
    </div>
  );
}

export function DashboardThemeToggle({ value, onChange }: { value: "modern" | "tower"; onChange: (v: "modern" | "tower") => void }) {
  return (
    <div role="radiogroup" aria-label="Dashboard style" className="inline-flex rounded-lg border border-input bg-background p-1">
      {(["modern", "tower"] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`min-h-9 rounded-md px-3 text-sm font-semibold ${value === v ? "bg-primary text-primary-foreground" : "text-foreground"}`}>{v === "modern" ? "Modern" : "Sales Tower"}</button>)}
    </div>
  );
}
