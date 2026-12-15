import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/lib/use-workspace";
import { isDealerManager } from "@/lib/team/roles";
import { canCloseBoardDeal, recordBoardSale } from "@/lib/tower/record-sale";

export function RecordSale({ dealershipId, userId, customerId, name }: { dealershipId: string; userId: string; customerId: string; name: string }) {
  const { roles } = useWorkspace(dealershipId);
  const manager = isDealerManager(roles);
  const [confirm, setConfirm] = useState(false);
  const qc = useQueryClient();
  const deals = useQuery({ queryKey: ["board-sale-deals", dealershipId, customerId], enabled: manager && confirm, queryFn: async () => {
    const r = await supabase.from("deals").select("id, status").eq("dealership_id", dealershipId).eq("customer_id", customerId).neq("status", "lost").order("updated_at", { ascending: false }).limit(2);
    if (r.error) throw r.error;
    return r.data ?? [];
  } });
  const save = useMutation({ mutationFn: () => recordBoardSale(dealershipId, userId, customerId), onSuccess: async () => {
    toast.success("Sale recorded. The sales board is updated.");
    await Promise.all(["sales-tower", "tower-salesperson-profile", "customers", "deals", "myday"].map(key => qc.invalidateQueries({ queryKey: [key, dealershipId] })));
    await Promise.all(["lead-detail", "deal", "board-sale-deals"].map(key => qc.invalidateQueries({ queryKey: [key] })));
    setConfirm(false);
  } });
  if (!manager) return null;
  if (!confirm) return <Button size="sm" variant="outline" onClick={() => setConfirm(true)} aria-label={`Record sale for ${name}`}>Record sale</Button>;
  const deal = deals.data?.[0];
  const multiple = (deals.data?.length ?? 0) > 1;
  const ready = deals.isSuccess && !multiple && (!deal || canCloseBoardDeal(deal.status));
  return <div className="basis-full space-y-2 rounded-md border bg-muted/30 p-3 text-sm">
    <p>{name}: record a delivered sale on this salesperson's board today?</p>
    {deals.isPending && <p role="status">Checking deal approval…</p>}
    {deals.isError && <p role="alert">Couldn't check deals. <button className="underline" onClick={() => void deals.refetch()}>Try again</button></p>}
    {ready && <p className="text-xs text-muted-foreground">{deal && deal.status !== "sold" ? "This also closes the approved deal as sold." : "This records the customer's sold status for the board."} No inventory, payment or paperwork is changed.</p>}
    {multiple && <p role="alert">Multiple deals need review in Deal Desk.</p>}
    {deal && <Button asChild size="sm" variant="outline"><Link to="/d/$dealershipId/deals/$dealId" params={{ dealershipId, dealId: deal.id }}>Open deal worksheet</Link></Button>}
    {deal && !canCloseBoardDeal(deal.status) && <p>Complete manager approval in the worksheet before marking sold.</p>}
    {save.isError && <p role="alert">{save.error instanceof Error ? save.error.message : "Couldn't save the sale."}</p>}
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!ready || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Confirm sold"}</Button><Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => { setConfirm(false); save.reset(); }}>Cancel</Button></div>
  </div>;
}