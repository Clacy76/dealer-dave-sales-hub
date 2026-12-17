import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recoveryEmailSchema } from "@/lib/auth/password-reset";

/**
 * The signed-in person's own backup email for password resets. An address a manager entered
 * is only a request: it receives nothing until this person confirms it here.
 */
export function BackupEmailCard({ userId, accountEmail }: { userId: string; accountEmail: string | null | undefined }) {
  const qc = useQueryClient();
  const key = ["my-backup-email", userId];
  const [draft, setDraft] = useState("");
  const { data, isLoading, isError } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [saved, request] = await Promise.all([
        supabase.from("staff_recovery_emails").select("recovery_email").eq("user_id", userId).maybeSingle(),
        supabase.from("staff_recovery_email_requests").select("recovery_email").eq("user_id", userId).maybeSingle(),
      ]);
      if (saved.error) throw saved.error;
      if (request.error) throw request.error;
      return { saved: saved.data?.recovery_email ?? null, requested: request.data?.recovery_email ?? null };
    },
  });
  const done = (message: string) => async () => { await qc.invalidateQueries({ queryKey: key }); toast.success(message); };
  const failed = (error: unknown) => { toast.error(error instanceof Error ? error.message : "That did not save. Please retry."); };

  const confirm = useMutation({
    mutationFn: async () => {
      const { data: ok, error } = await supabase.rpc("confirm_my_recovery_email");
      if (error) throw error;
      if (!ok) throw new Error("There is no backup email waiting for your confirmation.");
    },
    onSuccess: done("Backup email confirmed."), onError: failed,
  });
  const decline = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("staff_recovery_email_requests").delete().eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: done("Backup email request removed."), onError: failed,
  });
  const save = useMutation({
    mutationFn: async (value: string) => {
      const parsed = recoveryEmailSchema.safeParse(value);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Enter a valid recovery email");
      if (accountEmail && parsed.data === accountEmail.trim().toLowerCase()) throw new Error("Use a different email than your sign-in email");
      const { error } = await supabase.from("staff_recovery_emails")
        .upsert({ user_id: userId, recovery_email: parsed.data, set_by: userId, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: async () => { setDraft(""); await done("Backup email saved.")(); }, onError: failed,
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("staff_recovery_emails").delete().eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: done("Backup email removed."), onError: failed,
  });
  const busy = confirm.isPending || decline.isPending || save.isPending || remove.isPending;

  return (
    <section aria-labelledby="backup-email-heading" className="mt-8 rounded-xl border bg-card p-5 shadow-card">
      <h2 id="backup-email-heading" className="font-display text-lg font-semibold">Backup email for password resets</h2>
      <p className="mt-1 text-sm text-muted-foreground">Forgot password also sends the reset link here, so a work email filter can't block it. Only you can turn an address on.</p>
      {isLoading ? <p className="mt-4 text-sm text-muted-foreground">Loading…</p> : isError || !data ? <p role="alert" className="mt-4 text-sm text-destructive">Your backup email could not be loaded. Reload to retry.</p> : (
        <div className="mt-4 space-y-4">
          {data.requested && (
            <div role="status" className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">
              <p>Your manager added <strong className="break-all">{data.requested}</strong> as your backup email. It is not in use until you confirm it is yours.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" disabled={busy} onClick={() => confirm.mutate()}>Confirm this email</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => decline.mutate()}>Not mine</Button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p>{data.saved ? <>In use: <strong className="break-all">{data.saved}</strong></> : "No backup email is in use."}</p>
            {data.saved && <Button size="sm" variant="outline" disabled={busy} onClick={() => remove.mutate()}>Remove</Button>}
          </div>
          <form className="flex max-w-md flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); save.mutate(draft); }}>
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="my-backup-email">{data.saved ? "Change backup email" : "Add a backup email"}</Label>
              <Input id="my-backup-email" type="email" maxLength={254} autoComplete="email" placeholder="Personal email, like Gmail" value={draft} onChange={(event) => setDraft(event.target.value)} />
            </div>
            <Button type="submit" disabled={busy || !draft.trim()}>Save backup email</Button>
          </form>
        </div>
      )}
    </section>
  );
}
