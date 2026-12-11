import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

export function DeleteTeamProfile({ name, busy, onDelete }: {
  name: string; busy: boolean; onDelete: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  function changeOpen(value: boolean) {
    if (busy) return;
    setOpen(value); setConfirmed(false); setError("");
  }
  async function remove() {
    if (!confirmed || busy) return;
    setError("");
    try { await onDelete(); setOpen(false); setConfirmed(false); }
    catch (e) { setError(e instanceof Error ? e.message : "The profile could not be deleted. Nothing was changed."); }
  }
  return <AlertDialog open={open} onOpenChange={changeOpen}>
    <AlertDialogTrigger asChild><Button size="sm" variant="outline" disabled={busy} aria-label={`Delete profile for ${name}`}>Delete profile</Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete team profile?</AlertDialogTitle>
        <AlertDialogDescription>
          Remove {name} from this dealership’s team and revoke all their roles here. Their leads, clients and conversations stay in this dealership’s unassigned pool for managers to reassign. No client or conversation history is deleted.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <p className="text-sm text-muted-foreground">Their login and access to other dealerships stay unchanged. This dealership’s business cards are disabled and pending invitations expire. Tasks and appointments are retained; managers must review and reassign any unfinished work.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} className="mt-1" />I understand that dealership access is removed and clients are kept unassigned.</label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
        <Button variant="destructive" disabled={!confirmed || busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete profile & keep clients"}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}