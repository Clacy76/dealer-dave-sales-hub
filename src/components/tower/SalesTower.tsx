import { useLayoutEffect, useRef, useState } from "react";
import { isManagerOrConsultant } from "@/lib/team/roles";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { VIEW_LABEL, parseGoal, viewOptions, viewScope, type ViewAs } from "@/lib/tower/view-as";
import { ArrowLeft, CalendarDays, Car, Mic, MessageSquare, QrCode, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { teamQuery } from "@/lib/queries";
import { customerName } from "@/lib/crm/queries";
import { isManager, type DealershipRole } from "@/lib/modules";
import { canPrintInventory } from "@/lib/workspace-access";
import { tally, markGlyph, fmtUnits, weekOfMonth } from "@/lib/tower/tally";
import { isFeaturedOnSalesBoard } from "@/lib/tower/board-visibility";
import { Spotlight } from "@/components/crm/Spotlight";
import { useAssistantName, useOpenAssistant } from "@/components/assistant/AssistantDock";
import { useOpenDashboardConversation } from '@/components/assistant/DashboardAssistant';
import lamp from "@/assets/tower/lamp.webp";
import pencup from "@/assets/tower/pencup.webp";
import keyring from "@/assets/tower/keyring.webp";
import markers from "@/assets/tower/markers.webp";
import { MeetingControls } from '@/components/team/MeetingControls';
import { GamePlan } from '@/components/team/GamePlan';
import { MyGamePlan } from '@/components/team/MyGamePlan';
import { SalespersonProfile } from './SalespersonProfile';
import { MatchupCard } from '@/components/league/MatchupCard';

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const TAGS = ["tag-blue", "tag-red", "tag-green", "tag-gold"];
const time = (s: string) => new Date(s).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dayWord = (s: string) => { const d = new Date(s); const t = new Date(); const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) / 864e5); return diff < 0 ? "Overdue" : diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : d.toLocaleDateString([], { month: "short", day: "numeric" }); };
const daysSince = (s: string) => Math.max(0, Math.floor((Date.now() - new Date(s).getTime()) / 864e5));

/** Optional "Sales Tower" dashboard. Every read runs under RLS as the signed-in user; salespeople are additionally filtered to their own records. */
export function SalesTower({ dealershipId, dealershipName, roles, me, scope, viewAs: chosenView, onViewAs }: { dealershipId: string; dealershipName: string; roles: DealershipRole[]; me: string; scope: "c" | "d"; /** The person's saved viewpoint for this dealership; without it the board keeps its own choice for this visit. */ viewAs?: ViewAs; onViewAs?: (v: ViewAs) => void }) {
  const realManager = isManager(roles);
  const now = new Date();
  const qc = useQueryClient();
  const [localView, setLocalView] = useState<ViewAs>(() => viewOptions(roles)[0]!);
  const viewAs = chosenView ?? localView;
  const setViewAs = (v: ViewAs) => { if (onViewAs) onViewAs(v); else setLocalView(v); };
  const [previewUser, setPreviewUser] = useState<string | null>(null);
  const [profileUser, setProfileUser] = useState<{ id: string; name: string } | null>(null);
  const vs = viewScope(roles, viewAs, me, previewUser);
  const manager = vs.storeWide;
  const who = vs.filterUser ?? me;
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<"board" | "customers" | "sold" | "goal" | "followups">("board");
  const [goalDraft, setGoalDraft] = useState<Record<string, string>>({});
  const [savingGoals, setSavingGoals] = useState(false);
  const [period, setPeriod] = useState(() => ({ y: now.getFullYear(), m: now.getMonth() }));
  const boardRef = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);
  const assistant = useAssistantName();
  const openAssistant = useOpenAssistant();
  const openDashboard = useOpenDashboardConversation();
  const team = useQuery({ ...teamQuery(dealershipId), enabled: realManager });

  const q = useQuery({
    queryKey: ["sales-tower", dealershipId, who, manager, period.y, period.m],
    queryFn: async () => {
      const mine = <T extends { eq: (c: string, v: string) => T }>(b: T, col: string) => (manager ? b : b.eq(col, who));
      const start = new Date(period.y, period.m, 1).toISOString(); const end = new Date(period.y, period.m + 1, 1).toISOString();
      const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0); const dayEnd = new Date(dayStart.getTime() + 864e5);
      const [appts, tasks, leads, sold, cars, goals] = await Promise.all([
        mine(supabase.from("appointments").select("id, kind, starts_at, customer_id, assigned_to, customers(first_name, last_name), vehicles(year, model)").eq("dealership_id", dealershipId).eq("status", "scheduled").gte("starts_at", dayStart.toISOString()).lt("starts_at", dayEnd.toISOString()).order("starts_at").limit(20), "assigned_to"),
        mine(supabase.from("sales_tasks").select("id, title, due_at, customer_id, customers(first_name, last_name)").eq("dealership_id", dealershipId).eq("status", "open").order("due_at").limit(20), "assigned_to"),
        mine(supabase.from("customers").select("id, first_name, last_name, status").eq("dealership_id", dealershipId).not("status", "in", "(sold,lost)").order("created_at", { ascending: false }).limit(40), "assigned_to"),
        mine(supabase.from("customers").select("id, first_name, last_name, assigned_to, updated_at").eq("dealership_id", dealershipId).eq("status", "sold").gte("updated_at", start).lt("updated_at", end).limit(2000), "assigned_to"),
        supabase.from("vehicles").select("id, year, make, model, created_at").eq("dealership_id", dealershipId).eq("status", "available").is("missing_since", null).order("created_at").limit(3),
        supabase.from("sales_goals").select("id, user_id, units").eq("dealership_id", dealershipId).eq("year", period.y).eq("month", period.m + 1),
      ]);
      for (const r of [appts, tasks, leads, sold, cars, goals]) if (r.error) throw r.error;
      return { appts: appts.data ?? [], tasks: tasks.data ?? [], leads: leads.data ?? [], sold: sold.data ?? [], cars: cars.data ?? [], goals: goals.data ?? [] };
    },
  });
  useLayoutEffect(() => { if (!open && boardRef.current) boardRef.current.scrollTop = scroll.current; }, [open, view]);
  const openCustomer = (id: string | null) => { if (!id) return; if (boardRef.current) scroll.current = boardRef.current.scrollTop; setOpen(id); };

  const d = q.data;
  const t = tally((d?.sold ?? []).map((c) => ({ id: c.id, date: c.updated_at, credited: c.assigned_to ? [c.assigned_to] : [] })), period.y, period.m);
  const soldName = new Map((d?.sold ?? []).map((c) => [c.id, customerName(c)]));
  const nameOf = new Map((team.data ?? []).map((m) => [m.user_id, (m.profile?.full_name || m.profile?.email || "Team member").split(" ")[0]!]));
  const people = manager
    ? [...new Map((team.data ?? []).filter((m) => m.active && !m.platform_granted && isFeaturedOnSalesBoard(m.user_id) && (t.byPerson.has(m.user_id) || isManagerOrConsultant([m.role]))).map((m) => [m.user_id, { id: m.user_id, name: nameOf.get(m.user_id)! }])).values()]
    : isFeaturedOnSalesBoard(who) ? [{ id: who, name: who === me ? "Me" : (nameOf.get(who) ?? "Salesperson") }] : [];
  const isCurrent = period.y === now.getFullYear() && period.m === now.getMonth();
  const thisWeek = isCurrent ? weekOfMonth(now) : -1;
  const dueTasks = d?.tasks.filter((x) => x.due_at <= new Date(new Date().setHours(23, 59, 59, 999)).toISOString());
  const delivered = manager ? t.store : (t.byPerson.get(who)?.total ?? 0);
  const goalOf = (uid: string | null) => d?.goals.find((g) => (g.user_id ?? null) === uid)?.units ?? null;
  const headGoal = manager ? goalOf(null) : goalOf(who);
  const goalPeople = (team.data ?? []).filter((m) => m.active && !m.platform_granted && isFeaturedOnSalesBoard(m.user_id) && isManagerOrConsultant([m.role])).filter((m, i, a) => a.findIndex((x) => x.user_id === m.user_id) === i);
  async function saveGoals() {
    const entries = [["store", null] as const, ...goalPeople.map((m) => [m.user_id, m.user_id] as const)];
    const changes: { uid: string | null; v: number | null }[] = [];
    for (const [k, uid] of entries) {
      if (!(k in goalDraft)) continue;
      const v = parseGoal(goalDraft[k]!); if (v === "invalid") { toast.error("Goals must be whole or half units between 0 and 10,000."); return; }
      changes.push({ uid, v });
    }
    setSavingGoals(true);
    try {
      for (const c of changes) {
        const ex = d?.goals.find((g) => (g.user_id ?? null) === c.uid);
        const r = c.v === null ? (ex ? await supabase.from("sales_goals").delete().eq("id", ex.id) : { error: null })
          : ex ? await supabase.from("sales_goals").update({ units: c.v, updated_by: me, updated_at: new Date().toISOString() }).eq("id", ex.id)
          : await supabase.from("sales_goals").insert({ dealership_id: dealershipId, year: period.y, month: period.m + 1, user_id: c.uid, units: c.v, updated_by: me });
        if (r.error) throw r.error;
      }
      toast.success("Goals saved."); setGoalDraft({}); await qc.invalidateQueries({ queryKey: ["sales-tower", dealershipId] });
    } catch { toast.error("Couldn't save goals. Nothing else was changed."); } finally { setSavingGoals(false); }
  }
  const options = viewOptions(roles);

  return (
    <div className="sales-tower tower-desk relative">
      {realManager && profileUser && <SalespersonProfile key={profileUser.id} dealershipId={dealershipId} userId={profileUser.id} name={profileUser.name} year={period.y} month={period.m} onClose={() => setProfileUser(null)} onOpenCustomer={(id) => { setProfileUser(null); openCustomer(id); }} />}
      <div className="tower-titlebar">
        <h1 className="tower-title">{manager ? "The Sales Tower" : "My Sales Desk"}</h1>
        <span className="tower-divider" aria-hidden />
        <p className="tower-subtitle">Let’s put some X’s on the board.</p>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {options.length > 1 && <div role="radiogroup" aria-label="View as" className="dash-style-toggle">
            {options.map((o) => <button key={o} type="button" role="radio" aria-checked={vs.view === o} onClick={() => { setViewAs(o); setOpen(null); setView("board"); }}>{VIEW_LABEL[o].replace(" view", "")}</button>)}
          </div>}
          {vs.canPickPerson && <select aria-label="Salesperson to preview" className="tower-select" value={who} onChange={(e) => setPreviewUser(e.target.value)}>
            <option value={me}>Me</option>
            {goalPeople.filter((m) => m.user_id !== me).map((m) => <option key={m.user_id} value={m.user_id}>{m.profile?.full_name || m.profile?.email || "Team member"}</option>)}
          </select>}
        </div>
      </div>
      <p className="sr-only">{dealershipName}</p>
      {q.error && <p role="alert" className="tower-plate mb-3 p-3 font-semibold">Couldn't load the board. Refresh to try again.</p>}

      <div className="tower-stats">
        {[
          { k: manager ? "Units delivered" : "My units delivered", v: d ? fmtUnits(delivered) : "—", go: () => { setOpen(null); setView("sold"); } },
          { k: "Monthly goal", v: headGoal != null ? fmtUnits(headGoal) : "—", note: headGoal != null ? `${fmtUnits(delivered)} of ${fmtUnits(headGoal)}` : vs.canEditGoals ? "Tap to set" : "Not set", go: () => { setOpen(null); setView("goal"); } },
          { k: "Appointments today", v: d ? d.appts.length : "—", to: true },
          { k: "Follow-ups due", v: dueTasks ? dueTasks.length : "—", go: () => { setOpen(null); setView("followups"); } },
        ].map((m) => {
          const inner = <><span className="screw tl" /><span className="screw tr" /><span className="screw bl" /><span className="screw br" /><p className="tower-stat-label">{m.k}</p><p className="tower-stat-value">{m.v}</p>{m.note && <p className="tower-stat-note">{m.note}</p>}</>;
          return m.to
            ? <Link key={m.k} to={scope === "d" ? "/d/$dealershipId/calendar" : "/c/$dealershipId/calendar"} params={{ dealershipId }} className="tower-plate tower-stat tower-stat-link">{inner}</Link>
            : <button key={m.k} type="button" onClick={m.go} className="tower-plate tower-stat tower-stat-link">{inner}</button>;
        })}
      </div>

      <div className="tower-middle">
        <section className="tower-whiteboard" aria-label={open ? "Customer workspace" : "Sales board"}>
          <div className="tower-whiteboard-surface">
            {open ? (
              <div className="p-3">
                <button type="button" onClick={() => setOpen(null)} className="tower-chrome-btn mb-3"><ArrowLeft className="size-5" />Back to Dashboard</button>
                <Spotlight dealershipId={dealershipId} customerId={open} me={me} />
              </div>
            ) : (
              <div ref={boardRef} className="tower-board-scroll">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="tower-marker-title">{view === "board" ? `${MONTHS[period.m]} Sales Board` : view === "sold" ? `Sold in ${MONTHS[period.m]}` : view === "goal" ? `${MONTHS[period.m]} Goals` : view === "followups" ? "Follow-ups" : manager ? "Open Customers" : "My Customers"}</h2>
                  <div className="flex items-center gap-2">
                    <div role="tablist" aria-label="Board view" className="tower-board-tabs">
                      <button role="tab" aria-selected={view === "board"} onClick={() => setView("board")}>Board</button>
                      <button role="tab" aria-selected={view === "customers"} onClick={() => setView("customers")}>Customers</button>
                      <button role="tab" aria-selected={view === "sold"} onClick={() => setView("sold")}>Sold</button>
                      <button role="tab" aria-selected={view === "goal"} onClick={() => setView("goal")}>Goals</button>
                      <button role="tab" aria-selected={view === "followups"} onClick={() => setView("followups")}>Follow-ups</button>
                    </div>
                    {(view === "board" || view === "sold" || view === "goal") && <select aria-label="Month" value={`${period.y}-${period.m}`} onChange={(e) => { const [y, m] = e.target.value.split("-").map(Number); setPeriod({ y: y!, m: m! }); }} className="tower-select">
                      {Array.from({ length: 12 }, (_, i) => { const dt = new Date(now.getFullYear(), now.getMonth() - i, 1); return <option key={i} value={`${dt.getFullYear()}-${dt.getMonth()}`}>{MONTHS[dt.getMonth()]} {dt.getFullYear()}</option>; })}
                    </select>}
                  </div>
                </div>
                {view === "board" ? (<>
                  <table className="tower-grid">
                    <thead><tr><th className="text-left">Salesperson</th>{Array.from({ length: t.cols }, (_, i) => <th key={i}>{i === thisWeek ? "This Week" : `Week ${i + 1}`}</th>)}<th>Units</th><th>Goal</th></tr></thead>
                    <tbody>
                      {people.map((p) => { const row = t.byPerson.get(p.id); return (
                        <tr key={p.id}>
                          <td className="tower-name">{realManager ? <button type="button" className="underline decoration-dotted underline-offset-4" aria-label={`View ${team.data?.find((m) => m.user_id === p.id)?.profile?.full_name || p.name}'s profile and stats`} onClick={() => setProfileUser({ id: p.id, name: team.data?.find((m) => m.user_id === p.id)?.profile?.full_name || p.name })}>{p.name}</button> : p.name}</td>
                          {Array.from({ length: t.cols }, (_, i) => <td key={i} className="text-center">{(row?.cols[i] ?? []).map((mk) => <button key={mk.deliveryId} type="button" onClick={() => openCustomer(mk.deliveryId)} aria-label={`Open ${soldName.get(mk.deliveryId) ?? "customer"}`} className={mk.share >= 1 ? "tower-x" : "tower-slash"}>{markGlyph(mk.share)}</button>)}</td>)}
                          <td className="tower-units">{fmtUnits(row?.total ?? 0)}</td>
                          <td className="tower-goal">{goalOf(p.id) != null ? fmtUnits(goalOf(p.id)!) : "—"}</td>
                        </tr>); })}
                      {manager && people.length > 0 && <tr className="tower-store"><td className="tower-name">Store</td>{t.storeCols.map((n, i) => <td key={i} className="text-center">{n || ""}</td>)}<td className="tower-units">{t.store}</td><td className="tower-goal">{goalOf(null) != null ? fmtUnits(goalOf(null)!) : "—"}</td></tr>}
                    </tbody>
                  </table>
                  {d && !d.sold.length && <p className="tower-hand mt-2">No customers marked sold in {MONTHS[period.m]} yet.</p>}
                  <p className="tower-legend"><span className="tower-x">X</span> = 1 unit <span className="tower-slash ms-4">/</span> = ½ unit</p>
                </>) : view === "sold" ? (
                  <ul className="tower-customers">
                    {d && !d.sold.length && <li className="tower-hand">No customers marked sold in {MONTHS[period.m]} yet.</li>}
                    {d?.sold.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map((c) => <li key={c.id}><button type="button" onClick={() => openCustomer(c.id)}>{customerName(c)}</button><span>{new Date(c.updated_at).toLocaleDateString([], { month: "short", day: "numeric" })}{manager && c.assigned_to ? ` • ${nameOf.get(c.assigned_to) ?? ""}` : ""}</span></li>)}
                  </ul>
                ) : view === "goal" ? (
                  <div className="tower-customers space-y-2">
                    {!vs.canEditGoals && <p className="tower-hand">{headGoal != null ? `Goal: ${fmtUnits(headGoal)} units • Delivered: ${fmtUnits(delivered)}` : "No goal set yet. Your manager sets monthly goals."}</p>}
                    {vs.canEditGoals && <>
                      {[{ k: "store", uid: null as string | null, label: "Store goal" }, ...goalPeople.map((m) => ({ k: m.user_id, uid: m.user_id as string | null, label: m.profile?.full_name || m.profile?.email || "Team member" }))].map((r) => (
                        <label key={r.k} className="flex items-center justify-between gap-3"><span className="tower-name">{r.label}</span>
                          <input inputMode="decimal" aria-label={`${r.label} units`} className="tower-select w-24 text-right" placeholder="—" value={goalDraft[r.k] ?? (goalOf(r.uid) != null ? String(goalOf(r.uid)) : "")} onChange={(e) => setGoalDraft({ ...goalDraft, [r.k]: e.target.value })} />
                        </label>))}
                      <button type="button" disabled={savingGoals || !Object.keys(goalDraft).length} onClick={saveGoals} className="tower-navy-btn">{savingGoals ? "Saving…" : "Save goals"}</button>
                    </>}
                  </div>
                ) : view === "followups" ? (
                  <ul className="tower-customers">
                    {d && !d.tasks.length && <li className="tower-hand">No open follow-ups.</li>}
                    {d?.tasks.map((x) => <li key={x.id}><button type="button" disabled={!x.customer_id} onClick={() => openCustomer(x.customer_id)}>{x.customers ? `${customerName(x.customers)} — ` : ""}{x.title}</button><span>{dayWord(x.due_at)}</span></li>)}
                    {scope === "d" && realManager && <li><Link to="/d/$dealershipId/follow-up" params={{ dealershipId }} className="tower-navy-btn">Open Follow-up Command Center</Link></li>}
                  </ul>
                ) : (
                  <ul className="tower-customers">
                    {d && !d.leads.length && <li className="tower-hand">No open customers.</li>}
                    {d?.leads.map((c) => <li key={c.id}><button type="button" onClick={() => openCustomer(c.id)}>{customerName(c)}</button><span>{c.status.replace(/_/g, " ")}</span></li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
          <div className="tower-tray" aria-hidden><img src={markers} alt="" /></div>
        </section>

        <div className="tower-right">
        <section className="tower-book" aria-label="Today's appointments">
          <div className="tower-rings" aria-hidden>{Array.from({ length: 7 }, (_, i) => <span key={i} />)}</div>
          <div className="tower-page">
            <h2 className="tower-book-title">Today’s Appointments</h2>
            {d && !d.appts.length && <p className="tower-book-empty">No appointments today.</p>}
            <ul>{d?.appts.slice(0, 4).map((a) => (
              <li key={a.id}><button type="button" onClick={() => openCustomer(a.customer_id)}>
                <span className="tower-appt-main">{time(a.starts_at)} • {a.customers ? customerName(a.customers) : "Customer"}</span>
                <span className="tower-appt-sub">{[a.vehicles ? `${a.vehicles.year ?? ""} ${a.vehicles.model ?? ""}`.trim() : a.kind.replace(/_/g, " "), manager ? nameOf.get(a.assigned_to) : null].filter(Boolean).join(" • ")}</span>
              </button></li>))}</ul>
            <Link to={scope === "d" ? "/d/$dealershipId/calendar" : "/c/$dealershipId/calendar"} params={{ dealershipId }} className="tower-navy-btn"><CalendarDays className="size-5" />View appointments</Link>
            <MeetingControls dealershipId={dealershipId} manager={realManager} tower />
          </div>
        </section>
        <MatchupCard dealershipId={dealershipId} who={who} scope={vs.storeWide ? "d" : "c"} />
        </div>
      </div>

      <div className="tower-lower">
        <img src={lamp} alt="" aria-hidden className="tower-lamp" />
        <img src={pencup} alt="" aria-hidden className="tower-pencup" />
        <section className="tower-pad" aria-label="Follow-up desk">
          <div className="tower-pad-binding" aria-hidden />
          <h2 className="tower-pad-title">Follow-up Desk</h2>
          {d && !d.tasks.length && <p className="tower-pad-line">No open follow-ups.</p>}
          <ul>{d?.tasks.slice(0, 4).map((x) => (
            <li key={x.id} className="tower-pad-line"><span className="tower-check" aria-hidden />
              <button type="button" disabled={!x.customer_id} onClick={() => openCustomer(x.customer_id)} className="min-w-0 flex-1 truncate text-left">{x.customers ? `${customerName(x.customers)} — ` : ""}{x.title}</button>
              <span className="shrink-0">{dayWord(x.due_at)}</span></li>))}</ul>
        </section>

        <section className="tower-keys" aria-label="Inventory opportunities">
          <img src={keyring} alt="" aria-hidden className="tower-keyring" />
          <span className="tower-tag tag-cream">Inventory Opportunities</span>
          {d && !d.cars.length && <span className="tower-tag tag-cream">No available vehicles</span>}
          {d?.cars.map((v, i) => (
            <Link key={v.id} to={scope === "d" ? "/d/$dealershipId/inventory/$vehicleId" : "/c/$dealershipId/inventory"} params={{ dealershipId, vehicleId: v.id }} className={`tower-tag ${TAGS[i % 4]}`}>
              {v.model ?? v.make ?? "Vehicle"} • {daysSince(v.created_at)} days
            </Link>))}
        </section>

        <section className="tower-plate tower-intercom" aria-label={`Ask ${assistant}`}><span className="screw tl" /><span className="screw tr" /><span className="screw bl" /><span className="screw br" />
          <div className="flex items-start gap-4"><Mic className="size-10 shrink-0" aria-hidden /><div className="border-s-2 border-current/30 ps-4"><h2 className="tower-intercom-title">Ask {assistant}</h2><p className="tower-intercom-sub">Your dealership AI assistant for customers, inventory, sales, and more.</p></div></div>
          <button type="button" disabled={!openAssistant && !openDashboard} onClick={() => open ? openAssistant?.({ type: 'lead', id: open }) : openDashboard?.()} className="tower-navy-btn"><MessageSquare className="size-5" />Start conversation</button>
        </section>
      </div>

      <nav className="tower-actions" aria-label="Quick actions">
        {!manager && who === me && <div className="w-full"><MyGamePlan dealershipId={dealershipId} me={me} tower /></div>}
        <div className="w-full"><GamePlan dealershipId={dealershipId} me={me} tower /></div>
        <Link to="/d/$dealershipId/leads" params={{ dealershipId }} className="tower-chrome-btn big"><UserPlus className="size-6" />Add Customer</Link>
        {canPrintInventory(roles) && <Link to="/d/$dealershipId/print" params={{ dealershipId }} className="tower-chrome-btn big"><QrCode className="size-6" />Print QR</Link>}
        <Link to={scope === "d" ? "/d/$dealershipId/inventory" : "/c/$dealershipId/inventory"} params={{ dealershipId }} className="tower-chrome-btn big"><Car className="size-6" />View Inventory</Link>
      </nav>
    </div>
  );
}
