import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2, RotateCcw } from "lucide-react";
import { deleteDealership, restoreDealership } from "@/lib/admin/admin.functions";
import { dealershipConfirmCode, deleteConfirmationValid, restoreConfirmationValid } from "@/lib/admin/access";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export type DirectoryDealer = { id: string; name: string; dealer_type: string; timezone: string; created_at: string; onboarding_completed: boolean; deleted_at: string | null; deletion_reason: string | null; vehicles: number; customers: number; users: number; feeds: number };

const when = (s: string) => new Date(s).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function DealerFacts({ d }: { d: DirectoryDealer }) {
  return <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
    <dt className="text-muted-foreground">Dealership ID</dt><dd className="break-all font-mono text-xs leading-5"><strong className="text-sm">{dealershipConfirmCode(d.id)}</strong>{d.id.slice(8)}</dd>
    <dt className="text-muted-foreground">Name</dt><dd className="font-semibold">{d.name}</dd>
    <dt className="text-muted-foreground">Created</dt><dd>{when(d.created_at)}</dd>
    <dt className="text-muted-foreground">Inventory</dt><dd>{d.vehicles} vehicles</dd>
    <dt className="text-muted-foreground">Leads</dt><dd>{d.customers} customers</dd>
    <dt className="text-muted-foreground">Users</dt><dd>{d.users} active members</dd>
    <dt className="text-muted-foreground">Feeds</dt><dd>{d.feeds} inventory feeds</dd>
    {d.deleted_at && <><dt className="text-muted-foreground">Deleted</dt><dd>{when(d.deleted_at)}{d.deletion_reason ? ` · ${d.deletion_reason}` : ""}</dd></>}
  </dl>;
}

/** Explicit confirmation dialog for soft delete / restore. The database RPC is the authority; this only collects intent. */
export function DealershipLifecycleDialog({ dealer, mode, onClose }: { dealer: DirectoryDealer | null; mode: "delete" | "restore"; onClose: () => void }) {
  const del = useServerFn(deleteDealership), res = useServerFn(restoreDealership), qc = useQueryClient();
  const [typed, setTyped] = useState(""), [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const close = () => { if (busy) return; setTyped(""); setReason(""); setError(null); onClose(); };
  if (!dealer) return null;
  const valid = mode === "delete" ? deleteConfirmationValid(dealer.id, typed) : restoreConfirmationValid(typed);
  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true); setError(null);
    try {
      const r = mode === "delete" ? await del({ data: { id: dealer.id, confirm: typed, reason: reason.trim() || undefined } }) : await res({ data: { id: dealer.id, confirm: typed } });
      if (!r.ok) { setError(r.error); return; }
      toast.success(mode === "delete" ? `${dealer.name} deleted. You can restore it from Show deleted.` : `${dealer.name} restored.`);
      await qc.invalidateQueries({ queryKey: ["corporate-overview"] });
      await qc.invalidateQueries({ queryKey: ["memberships"] });
      setBusy(false); close();
    } catch { setError("The change could not be saved. Nothing was changed."); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={o => !o && close()}>
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{mode === "delete" ? "Delete this dealership?" : "Restore this dealership?"}</DialogTitle>
        <DialogDescription>{mode === "delete"
          ? "It will be hidden from active lists. Its staff lose access, its QR links, D.A.I.V.E. chats and business cards stop working, and its feeds stop importing. Cars, customers, users, feeds and history are kept, and you can restore it later."
          : "Staff access, public QR links, D.A.I.V.E. chats, cards and approved feeds resume exactly as they were."}</DialogDescription>
      </DialogHeader>
      <div className="rounded-md border border-border bg-muted/40 p-4"><DealerFacts d={dealer} /></div>
      {mode === "delete" && <label className="block text-sm"><span className="font-medium">Reason (optional)</span><Textarea value={reason} maxLength={300} onChange={e => setReason(e.target.value)} placeholder="e.g. Duplicate of the main Hiline account" className="mt-1" /></label>}
      <label className="block text-sm"><span className="font-medium">{mode === "delete" ? <>Type the short ID <code className="rounded bg-muted px-1 font-mono">{dealershipConfirmCode(dealer.id)}</code> to confirm</> : <>Type <code className="rounded bg-muted px-1 font-mono">RESTORE</code> to confirm</>}</span>
        <Input aria-label="Confirmation" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" className="mt-1 font-mono" /></label>
      {error && <p role="alert" className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button variant="outline" onClick={close} disabled={busy}>Cancel</Button>
        <Button variant={mode === "delete" ? "destructive" : "default"} onClick={submit} disabled={!valid || busy}>
          {mode === "delete" ? <Trash2 /> : <RotateCcw />}{busy ? "Saving…" : mode === "delete" ? "Delete dealership" : "Restore dealership"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function DealershipDetailDialog({ dealer, onClose, onAction }: { dealer: DirectoryDealer | null; onClose: () => void; onAction: (mode: "delete" | "restore") => void }) {
  if (!dealer) return null;
  return <Dialog open onOpenChange={o => !o && onClose()}>
    <DialogContent className="max-w-lg">
      <DialogHeader><DialogTitle>{dealer.name}</DialogTitle><DialogDescription>{dealer.deleted_at ? "Deleted · hidden from active lists" : "Active dealership"} · {dealer.dealer_type} · {dealer.timezone} · Onboarding {dealer.onboarding_completed ? "completed" : "incomplete"}</DialogDescription></DialogHeader>
      <DealerFacts d={dealer} />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Close</Button>
        {dealer.deleted_at ? <Button onClick={() => onAction("restore")}><RotateCcw />Restore</Button> : <Button variant="destructive" onClick={() => onAction("delete")}><Trash2 />Delete dealership</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
