import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dailyPlan } from "@/lib/game-plan/client";
import { buildMyPlan, myPlanQuery, readMyPlanFacts, saveMyPlan, type MyPlanItem } from "@/lib/game-plan/my-plan";

/** The salesperson's own plan for today, built from their real appointments, follow-ups, new leads and manager targets. */
export function MyGamePlan({ dealershipId, me, tower = false }: { dealershipId: string; me: string; tower?: boolean }) {
  const store = useQuery(dailyPlan(dealershipId));
  const day = store.data?.today ?? "";
  const mine = useQuery({ ...myPlanQuery(dealershipId, me, day), enabled: !!day });
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const items = mine.data?.items ?? [];
  const put = async (next: MyPlanItem[], regenerated: boolean) => {
    await saveMyPlan(dealershipId, me, day, next, regenerated);
    await qc.invalidateQueries({ queryKey: ["my-game-plan", dealershipId, me] });
  };
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(""); try { await work(); } catch (e) { setError(e instanceof Error ? e.message : "Could not save your plan. Try again."); } finally { setBusy(false); } };
  const generate = () => run(async () => {
    const plan = store.data?.plan;
    const targets = plan?.published_at ? plan.targets.filter((t) => t.user_id === me).map((t) => ({ id: t.id, label: t.label, quantity: t.quantity })) : [];
    await put(buildMyPlan(await readMyPlanFacts(dealershipId, me, targets), new Date(), items), true);
  });
  return (
    <section aria-label="My Game Plan" className={tower ? "tower-page mt-4 min-w-0 p-4" : "border-t py-4 min-w-0"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={tower ? "tower-book-title" : "font-display text-lg font-semibold"}>My Game Plan</h2>
        <Button className={tower ? "crm-desk-control" : ""} disabled={busy || !day} onClick={() => void generate()}><Sparkles className="size-4" />{mine.data ? "Update my game plan" : "Generate Game Plan"}</Button>
      </div>
      {mine.isError && <p role="alert" className="text-sm text-destructive">Your game plan could not be loaded. Refresh to try again.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!mine.data && !mine.isError && <p className="py-2 text-sm text-muted-foreground">Press Generate Game Plan to build today's list from your appointments, follow-ups, new leads and your manager's targets.</p>}
      {mine.data && !items.length && <p className="py-2 text-sm text-muted-foreground">Nothing is on record for you today: no appointments, follow-ups due or new leads. Add a lead or book an appointment, then update your plan.</p>}
      {items.length > 0 && <ul className="mt-2 divide-y">{items.map((i) => (
        <li key={i.id} className="py-2"><label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" className="mt-1 size-4 shrink-0" disabled={busy} checked={i.done} onChange={(e) => void run(() => put(items.map((x) => x.id === i.id ? { ...x, done: e.target.checked } : x), false))} /><span className={i.done ? "text-muted-foreground line-through" : ""}>{i.text}</span></label></li>))}</ul>}
      {mine.data && <p className="mt-2 text-xs text-muted-foreground">Built {new Date(mine.data.generated_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} from your own records · {items.filter((i) => i.done).length}/{items.length} done · Only you can see this list.</p>}
    </section>
  );
}
