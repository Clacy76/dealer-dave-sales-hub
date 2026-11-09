import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Gift, Copy, ShieldCheck, Send, XCircle, Link2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { hs36PartnerStatus, hs36SendToHarborShield } from "@/lib/hs36/hs36.functions";
import { cn } from "@/lib/utils";

export const HS36_NAME = "HarborShield ThreeSixty";
const STATUS: Record<string, { label: string; cls: string }> = {
  invited: { label: "Invited", cls: "bg-kpi-amber/20 text-kpi-amber" }, accepted: { label: "Accepted", cls: "bg-kpi-green/15 text-kpi-green" },
  declined: { label: "Declined", cls: "bg-muted text-muted-foreground" }, expired: { label: "Expired", cls: "bg-muted text-muted-foreground" }, cancelled: { label: "Cancelled", cls: "bg-muted text-muted-foreground" },
};
export function Hs36Status({ s, expiresAt }: { s: string; expiresAt?: string }) {
  const st = s === "invited" && expiresAt && new Date(expiresAt) < new Date() ? "expired" : s;
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS[st]?.cls)}>{STATUS[st]?.label ?? st}</span>;
}

/** Prominent "Gift HarborShield ThreeSixty" action. The database enforces program, role, stage, consent and dedupe rules. */
export function Hs36GiftButton({ dealershipId, customerId, dealId = null, size = "default", className }: { dealershipId: string; customerId: string; dealId?: string | null; size?: "sm" | "default"; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={size} onClick={() => setOpen(true)} className={cn("gap-1.5 bg-gradient-to-r from-primary to-accent text-primary-foreground shadow-card hover:opacity-90", className)}>
        <Gift className="size-4" />Gift {HS36_NAME}
      </Button>
      {open && <GiftDialog dealershipId={dealershipId} customerId={customerId} dealId={dealId} onClose={() => setOpen(false)} />}
    </>
  );
}

function GiftDialog({ dealershipId, customerId, dealId, onClose }: { dealershipId: string; customerId: string; dealId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const partner = useServerFn(hs36PartnerStatus); const send = useServerFn(hs36SendToHarborShield);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = ["hs36-cust", customerId];
  const q = useQuery({ queryKey: key, queryFn: async () => {
    const [prog, invs, cust, cons, p] = await Promise.all([
      supabase.from("hs36_programs").select("*").eq("dealership_id", dealershipId).maybeSingle(),
      supabase.from("hs36_invitations").select("id, status, channel, delivery_status, gift_months, expires_at, share_vehicle, share_documents, share_photos, share_with_dealer, sharing_revoked_at, hs36_sync_status, created_at").eq("customer_id", customerId).order("created_at", { ascending: false }).limit(5),
      supabase.from("customers").select("first_name, last_name, email, phone").eq("id", customerId).single(),
      supabase.from("followup_consents").select("channel, status, created_at").eq("customer_id", customerId).order("created_at", { ascending: false }),
      partner(),
    ]);
    const latest = (ch: string) => cons.data?.find((x) => x.channel === ch)?.status === "granted";
    return { prog: prog.data, invs: invs.data ?? [], cust: cust.data, email: latest("email"), sms: latest("sms"), connected: p.connected };
  } });
  const d = q.data; const open = d?.invs.find((i) => i.status === "invited" && new Date(i.expires_at) > new Date()) ?? d?.invs.find((i) => i.status === "accepted");
  const create = async (channel: "link" | "email" | "sms") => {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("hs36_create_invitation", { _customer: customerId, _deal: dealId as string, _channel: channel });
      if (error) throw error;
      const row = data?.[0]; if (!row) throw new Error("No invitation returned");
      setLink(`${window.location.origin}/hs36/${row.token}`);
      toast.success(channel === "link" ? "Invitation link ready — copy it now, it's shown only once" : `Saved. ${channel.toUpperCase()} sending isn't connected yet, so share the link too.`);
      qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["hs36-dash", dealershipId] });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const cancel = async (id: string) => { const { error } = await supabase.rpc("hs36_cancel_invitation", { _id: id }); if (error) toast.error(error.message); else { toast.success("Invitation cancelled"); setLink(null); qc.invalidateQueries({ queryKey: key }); } };
  const push = async (id: string) => { try { const r = await send({ data: { invitationId: id } }); r.ok ? toast.success(r.reason) : toast.warning(r.reason); qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); } };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-primary"><ShieldCheck className="size-5" /></span>Gift {HS36_NAME}</DialogTitle>
          <DialogDescription>{d?.cust ? `For ${d.cust.first_name} ${d.cust.last_name ?? ""}.` : ""} The customer decides. Nothing is created in HarborShield unless they accept, and accepting is not permission to market to them.</DialogDescription>
        </DialogHeader>
        {q.isLoading && <p role="status" className="text-sm text-muted-foreground">Loading…</p>}
        {d && !d.prog?.enabled && <p className="rounded-lg bg-muted p-3 text-sm">Your dealership owner hasn't turned on the {HS36_NAME} program yet.</p>}
        {d?.prog?.enabled && (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border bg-gradient-to-br from-primary/10 to-accent/10 p-3">
              <p className="font-semibold">{d.prog.gift_commercially_approved && d.prog.gift_months > 0 ? `${d.prog.gift_months} months complimentary, courtesy of your dealership` : "Free invitation (no complimentary period approved)"}</p>
              <p className="text-xs text-muted-foreground">Invite expires after {d.prog.invite_days} days · single use · eligible: {d.prog.eligible_stages.join(", ")}</p>
            </div>
            {open ? (
              <div className="space-y-2 rounded-xl border p-3">
                <div className="flex items-center gap-2"><Hs36Status s={open.status} expiresAt={open.expires_at} /><span className="text-xs text-muted-foreground">sent {new Date(open.created_at).toLocaleDateString()} by {open.channel}{open.delivery_status === "held_no_provider" ? " (held — sending not connected)" : ""}</span></div>
                {open.status === "accepted" && (
                  <>
                    <p className="text-xs">Customer shares with your dealership: <b>{open.share_with_dealer ? "Yes" : "No"}</b> · vehicle profile: <b>{open.share_vehicle ? "Yes" : "No"}</b>{open.sharing_revoked_at && <span className="text-destructive"> · sharing changed {new Date(open.sharing_revoked_at).toLocaleDateString()}</span>}</p>
                    <p className="text-xs text-muted-foreground">HarborShield account: {open.hs36_sync_status === "sent" ? "HarborShield sent the customer their sign-up email" : d.connected ? "ready to send" : "pending — HarborShield hasn't connected DealerIQ yet"}</p>
                    {open.hs36_sync_status !== "sent" && <Button size="sm" variant="outline" onClick={() => push(open.id)}><Send className="size-3.5" />Send to HarborShield</Button>}
                  </>
                )}
                {open.status === "invited" && <Button size="sm" variant="ghost" onClick={() => cancel(open.id)}><XCircle className="size-3.5" />Cancel invitation</Button>}
              </div>
            ) : (
              <div className="grid gap-2">
                <Button disabled={busy} onClick={() => create("link")}><Link2 className="size-4" />Create secure invitation link</Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" disabled={busy || !d.email || !d.cust?.email} onClick={() => create("email")}>Email{!d.email && " (no consent)"}</Button>
                  <Button variant="outline" disabled={busy || !d.sms || !d.cust?.phone} onClick={() => create("sms")}>Text{!d.sms && " (no consent)"}</Button>
                </div>
                <p className="text-[11px] text-muted-foreground">Email/text need recorded consent. No email or text provider is connected, so those are saved as held; share the link in person.</p>
              </div>
            )}
            {link && (
              <div className="space-y-1.5 rounded-xl border-2 border-primary/40 p-3">
                <p className="text-xs font-semibold">Invitation link (shown once)</p>
                <p className="break-all rounded bg-muted px-2 py-1 font-mono text-[11px]">{link}</p>
                <Button size="sm" onClick={() => { navigator.clipboard.writeText(link); toast.success("Copied"); }}><Copy className="size-3.5" />Copy link</Button>
              </div>
            )}
            {d.invs.filter((i) => i.id !== open?.id).length > 0 && <p className="text-xs text-muted-foreground">Earlier: {d.invs.filter((i) => i.id !== open?.id).map((i) => `${i.status} ${new Date(i.created_at).toLocaleDateString()}`).join(" · ")}</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
