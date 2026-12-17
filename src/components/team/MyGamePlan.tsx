import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Sparkles } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { coachMyPlan } from "@/lib/game-plan/my-plan.functions";
import { Button } from "@/components/ui/button";
import { dailyPlan } from "@/lib/game-plan/client";
import { applyCoach, buildMyPlan, myPlanQuery, readMyPlanFacts, saveMyPlan, type MyPlanItem } from "@/lib/game-plan/my-plan";

const OPEN_KEY = "diq-my-game-plan-open";

/** The salesperson's own plan for today: their real appointments, follow-ups, new leads and manager targets plus the everyday standards, ordered and tipped by the AI. */
export function MyGamePlan({ dealershipId, me, tower = false }: { dealershipId: string; me: string; tower?: boolean }) {
  const store = useQuery(dailyPlan(dealershipId));
  const day = store.data?.today ?? "";
  const mine = useQuery({ ...myPlanQuery(dealershipId, me, day), enabled: !!day });
  const qc = useQueryClient();
  const [open, setOpen] = useState(() => typeof localStorage === "undefined" || localStorage.getItem(OPEN_KEY) !== "0");
  const toggle = () => setOpen((o) => { try { localStorage.setItem(OPEN_KEY, o ? "0" : "1"); } catch { /* remembered for this visit only */ } return !o; });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const coach = useServerFn(coachMyPlan);
  const items = mine.data?.items ?? [];
  const put = async (next: MyPlanItem[], regenerated: boolean) => {
    await saveMyPlan(dealershipId, me, day, next, regenerated);
    await qc.invalidateQueries({ queryKey: ["my-game-plan", dealershipId, me] });
  };
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(""); setNotice(""); try { await work(); } catch (e) { setError(e instanceof Error ? e.message : "Could not save your plan. Try again."); } finally { setBusy(false); } };
  const generate = () => run(async () => {
    const plan = store.data?.plan;
    const targets = plan?.published_at ? plan.targets.filter((t) => t.user_id === me).map((t) => ({ id: t.id, label: t.label, quantity: t.quantity })) : [];
    const base = buildMyPlan(await readMyPlanFacts(dealershipId, me, targets), new Date(), items);
    const help = await coach({ data: { dealershipId, weekday: new Date().toLocaleDateString("en-US", { weekday: "long" }), items: base.map((i) => ({ id: i.id, text: i.text })) } }).catch(() => ({ ok: false as const }));
    await put(help.ok ? applyCoach(base, help.coach, items) : base, true);
    if (!help.ok) setNotice("The AI could not help just now, so this is your standard list. Press Update my game plan to try again.");
  });
  return (
    <section aria-label="My Game Plan" className={tower ? "tower-page mt-4 min-w-0 p-4" : "border-t py-4 min-w-0"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={tower ? "tower-book-title" : "font-display text-lg font-semibold"}><button type="button" aria-expanded={open} aria-controls="my-game-plan-body" onClick={toggle} className="inline-flex min-h-11 items-center gap-2 text-left"><ChevronDown className={open ? "size-5 shrink-0 transition-transform" : "size-5 shrink-0 -rotate-90 transition-transform"} aria-hidden />My Game Plan{!open && items.length > 0 && <span className="text-sm font-normal opacity-80">· {items.filter((i) => i.done).length}/{items.length} done</span>}</button></h2>
        <Button className={tower ? "crm-desk-control" : ""} disabled={busy || !day} onClick={() => void generate()}><Sparkles className="size-4" />{busy ? "Building your plan…" : mine.data ? "Update my game plan" : "Generate Game Plan"}</Button>
      </div>
      <div id="my-game-plan-body" hidden={!open}>
      {mine.isError && <p role="alert" className="text-sm text-destructive">Your game plan could not be loaded. Refresh to try again.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {!mine.data && !mine.isError && <p className="py-2 text-sm text-muted-foreground">Press Generate Game Plan and the AI builds today's list with you: your appointments, follow-ups, new leads and your manager's targets, plus 25 phone calls and your Facebook and Instagram posts.</p>}
      {items.length > 0 && <ul className="mt-2 divide-y">{items.map((i) => (
        <li key={i.id} className="py-2"><label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" className="mt-1 size-4 shrink-0" disabled={busy} checked={i.done} onChange={(e) => void run(() => put(items.map((x) => x.id === i.id ? { ...x, done: e.target.checked } : x), false))} /><span className="min-w-0"><span className={i.done ? "text-muted-foreground line-through" : ""}>{i.text}</span>{i.note && !i.done && <span className="mt-0.5 block text-xs text-muted-foreground">{i.note}</span>}</span></label></li>))}</ul>}
      {mine.data && <p className="mt-2 text-xs text-muted-foreground">Built {new Date(mine.data.generated_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} from your own records with AI help · you make and publish your own posts · {items.filter((i) => i.done).length}/{items.length} done · Only you can see this list.</p>}
      </div>
    </section>
  );
}
