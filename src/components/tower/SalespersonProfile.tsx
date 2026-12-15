import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { customerName } from "@/lib/crm/queries";
import { salespersonProfileQuery } from "@/lib/tower/salesperson-profile";
import { RecordSale } from "./RecordSale";

export function SalespersonProfile({ dealershipId, userId, name, year, month, onClose, onOpenCustomer }: {
  dealershipId: string; userId: string; name: string; year: number; month: number;
  onClose: () => void; onOpenCustomer: (id: string) => void;
}) {
  const q = useQuery(salespersonProfileQuery(dealershipId, userId, year, month));
  const d = q.data;
  const period = new Date(year, month, 1).toLocaleDateString([], { month: "long", year: "numeric" });
  return <Dialog open onOpenChange={(value) => { if (!value) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{d?.profile?.full_name || name} — Salesperson profile</DialogTitle>
        <DialogDescription>Dealership activity · {period}. Record delivered sales below; you remain in your management workspace.</DialogDescription>
      </DialogHeader>
      {q.isPending && <p role="status">Loading salesperson activity…</p>}
      {q.isError && <div role="alert"><p>Couldn't load this salesperson's activity. No stats are shown.</p><Button variant="outline" onClick={() => void q.refetch()}>Try again</Button></div>}
      {d && !q.isError && <>
        <div className="text-sm text-muted-foreground"><p>{d.profile?.title}</p><p>{d.profile?.email}</p><p>{d.profile?.phone}</p></div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Active leads", d.active], ["New leads this month", d.newLeads], ["Units delivered this month", d.sold],
            ["Open follow-ups", d.open], ["Overdue follow-ups", d.overdue], ["Completed follow-ups this month", d.completed],
          ].map(([label, value]) => <div key={label} className="rounded-lg border p-3"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-2xl font-semibold">{value}</dd></div>)}
        </dl>
        <p className="text-sm">Monthly goal: {d.goal ?? "Not set"}{d.goal !== null ? ` · ${d.sold} of ${d.goal} units` : ""}</p>
        <p className="text-xs text-muted-foreground">Active leads and open/overdue follow-ups are current. Monthly counts use the board's selected month; delivered units use customers marked sold in that month.</p>
        <section aria-label="Salesperson active leads">
          <h3 className="font-semibold">Active leads ({d.active})</h3>
          <p className="text-xs text-muted-foreground">Showing {d.leads.length} of {d.active}, newest first.</p>
          {!d.leads.length && <p className="text-sm">No active leads.</p>}
          <ul className="divide-y">{d.leads.map((lead) => <li key={lead.id} className="flex flex-wrap items-center justify-between gap-3 py-2"><Button variant="link" className="h-auto min-w-0 whitespace-normal p-0 text-left" onClick={() => onOpenCustomer(lead.id)}>{customerName(lead)}</Button><span className="text-xs text-muted-foreground">{lead.status.replace(/_/g, " ")}</span><RecordSale dealershipId={dealershipId} userId={userId} customerId={lead.id} name={customerName(lead)} /></li>)}</ul>
        </section>
        <section aria-label="Salesperson follow-ups">
          <h3 className="font-semibold">Who they're following up with ({d.open})</h3>
          <p className="text-xs text-muted-foreground">Showing {d.followups.length} of {d.open}, earliest due first.</p>
          {!d.followups.length && <p className="text-sm">No open follow-ups.</p>}
          <ul className="divide-y">{d.followups.map((task) => <li key={task.id} className="py-2"><Button variant="link" disabled={!task.customer_id} className="h-auto whitespace-normal p-0 text-left" onClick={() => { if (task.customer_id) onOpenCustomer(task.customer_id); }}>{task.customers ? `${customerName(task.customers)} — ` : ""}{task.title}</Button><p className="text-xs text-muted-foreground">Due {new Date(task.due_at).toLocaleString()}</p></li>)}</ul>
        </section>
      </>}
    </DialogContent>
  </Dialog>;
}