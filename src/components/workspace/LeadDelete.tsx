import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { deleteLead, deletedLeadsQuery, restoreLead } from "@/lib/crm/lead-delete";

/** Managers and administrators only; render behind `canDeleteLeads`. The database refuses everyone else. */
export function DeleteLeadButton({ dealershipId, customerId, name, onDeleted }: { dealershipId: string; customerId: string; name: string; onDeleted: () => void }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  async function remove() {
    setBusy(true); setError("");
    try {
      await deleteLead(dealershipId, customerId, reason);
      setOpen(false); toast.success(`${name} was deleted. Managers can restore it from Deleted leads.`);
      await qc.invalidateQueries(); onDeleted();
    } catch (e) { setError(e instanceof Error ? e.message : "That didn't go through. Nothing was changed."); }
    finally { setBusy(false); }
  }
  return (
    <AlertDialog open={open} onOpenChange={(v) => { if (!busy) { setOpen(v); setError(""); } }}>
      <AlertDialogTrigger asChild><Button variant="outline" className="min-h-10 border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"><Trash2 className="size-4" /> Delete lead</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>This lead disappears for the whole team, along with its conversations, appointments, tasks, deals and follow-up. Nothing is erased: a manager can restore it from Deleted leads, and it returns by itself if the customer contacts the store again.</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1"><Label htmlFor="lead-delete-reason">Reason (optional)</Label><Input id="lead-delete-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Duplicate, test entry, wrong store…" disabled={busy} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete lead"}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DeletedLeadsButton({ dealershipId, nameOf }: { dealershipId: string; nameOf: (id: string | null) => string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const list = useQuery(deletedLeadsQuery(dealershipId));
  const rows = list.data ?? [];
  async function restore(id: string, name: string) {
    setBusy(id);
    try { await restoreLead(dealershipId, id); toast.success(`${name} was restored.`); await qc.invalidateQueries(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "That didn't go through. Nothing was changed."); }
    finally { setBusy(null); }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" className="min-h-11"><Trash2 className="size-4" /> Deleted leads{rows.length ? ` (${rows.length})` : ""}</Button></DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Deleted leads</DialogTitle><DialogDescription>Hidden from the whole team. Only managers and administrators see this list. Restoring brings back the lead with its history.</DialogDescription></DialogHeader>
        {list.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading…</p>
          : list.isError ? <p role="alert" className="text-sm text-destructive">{list.error.message}</p>
          : !rows.length ? <p className="text-sm text-muted-foreground">No deleted leads.</p>
          : <ul className="divide-y">
            {rows.map((r) => { const name = `${r.first_name} ${r.last_name ?? ""}`.trim(); return (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                <div className="min-w-0 text-sm">
                  <p className="truncate font-semibold">{name}</p>
                  <p className="truncate text-xs text-muted-foreground">{[r.phone, r.email].filter(Boolean).join(" · ") || "No phone or email"}</p>
                  <p className="text-xs text-muted-foreground">Deleted {new Date(r.deleted_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} by {r.deleted_by ? nameOf(r.deleted_by) : "an administrator"}{r.delete_reason ? ` · ${r.delete_reason}` : ""}</p>
                </div>
                <Button size="sm" variant="outline" className="min-h-10 shrink-0" disabled={busy !== null} onClick={() => void restore(r.id, name)} aria-label={`Restore ${name}`}><Undo2 className="size-4" /> {busy === r.id ? "Restoring…" : "Restore"}</Button>
              </li>); })}
          </ul>}
      </DialogContent>
    </Dialog>
  );
}
