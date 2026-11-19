import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Mail, MessageSquare, Phone, Pause, Play, Send, ShieldCheck, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { leadFollowup, recordConsent, requestFollowupChange, setEnrollmentStatus } from "@/lib/followup/followup.functions";
import { REASON_LABEL } from "@/lib/followup/engine";
import { cn } from "@/lib/utils";

export const CH_ICON = { sms: MessageSquare, email: Mail, phone: Phone } as const;
export const STATUS_STYLE: Record<string, string> = {
  scheduled: "bg-primary/15 text-primary", held: "bg-kpi-amber/20 text-kpi-amber", sent: "bg-kpi-green/15 text-kpi-green",
  failed: "bg-destructive/15 text-destructive", skipped: "bg-muted text-muted-foreground", cancelled: "bg-muted text-muted-foreground",
};
export const STATUS_LABEL: Record<string, string> = { scheduled: "Upcoming", held: "Not sent — no provider", sent: "Sent", failed: "Failed", skipped: "Skipped", cancelled: "Cancelled" };
const when = (s: string) => new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Per-lead Dave follow-up timeline. Statuses come straight from the queue; "Sent" only appears after a provider confirmed it. */
export function LeadFollowUpTimeline({ dealershipId, customerId }: { dealershipId: string; customerId: string }) {
  const qc = useQueryClient();
  const load = useServerFn(leadFollowup);
  const setStatus = useServerFn(setEnrollmentStatus);
  const consentFn = useServerFn(recordConsent);
  const requestFn = useServerFn(requestFollowupChange);
  const [req, setReq] = useState("");
  const q = useQuery({ queryKey: ["lead-followup", customerId], queryFn: () => load({ data: { customerId } }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["lead-followup", customerId] });
  const act = async (p: Promise<unknown>, ok: string) => { try { await p; toast.success(ok); refresh(); } catch (e) { toast.error((e as Error).message); } };
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading follow-up…</p>;
  if (q.error) return <p className="text-sm text-destructive">Couldn't load follow-up.</p>;
  const d = q.data!;
  const live = d.enrollments.find((e: any) => e.status === "active" || e.status === "paused");
  const next = d.touches.find((t: any) => t.status === "scheduled");

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {live ? <Badge variant="secondary">{live.followup_cadences?.name} · {live.status}</Badge> : <Badge variant="outline">Not in a D.A.I.V.E. follow-up</Badge>}
        {next && <span className="text-xs text-muted-foreground">Next: {when(next.scheduled_for)} by {next.channel}</span>}
        {live && (live.status === "active"
          ? <Button size="sm" variant="outline" onClick={() => act(setStatus({ data: { dealershipId, enrollmentId: live.id, status: "paused" } }), "Follow-up paused")}><Pause className="size-3.5" />Pause</Button>
          : <Button size="sm" variant="outline" onClick={() => act(setStatus({ data: { dealershipId, enrollmentId: live.id, status: "active" } }), "Follow-up resumed")}><Play className="size-3.5" />Resume</Button>)}
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Contact consent">
        {(["sms", "email", "phone"] as const).map((ch) => {
          const st = d.consent[ch]; const Icon = CH_ICON[ch];
          return (
            <span key={ch} className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs", st === "granted" ? "border-kpi-green/40 text-kpi-green" : st === "revoked" ? "border-destructive/40 text-destructive" : "text-muted-foreground")}>
              <Icon className="size-3.5" />{ch.toUpperCase()}: {st === "granted" ? "consented" : st === "revoked" ? "opted out" : "no consent"}
              {st !== "revoked" && st !== "granted" && <button className="underline" onClick={() => { const src = prompt(`How did the customer agree to ${ch} follow-up? (e.g. "Signed web form 11/8")`); if (src) act(consentFn({ data: { dealershipId, customerId, channel: ch, granted: true, source: src } }), "Consent recorded"); }}><ShieldCheck className="inline size-3" /> record</button>}
              {st === "granted" && <button className="underline" aria-label={`Record ${ch} opt-out`} onClick={() => act(consentFn({ data: { dealershipId, customerId, channel: ch, granted: false, source: "Opt-out recorded by staff" } }), "Opt-out recorded")}><ShieldOff className="inline size-3" /></button>}
            </span>
          );
        })}
      </div>

      {d.touches.length > 0 && (
        <ol className="relative space-y-2 border-l pl-4">
          {d.touches.map((t: any) => { const Icon = CH_ICON[t.channel as keyof typeof CH_ICON]; return (
            <li key={t.id} className="relative">
              <span className={cn("absolute -left-[21px] top-1.5 size-2.5 rounded-full", t.status === "sent" ? "bg-kpi-green" : t.status === "failed" ? "bg-destructive" : t.status === "scheduled" ? "bg-primary" : "bg-muted-foreground/50")} />
              <div className="flex flex-wrap items-center gap-2">
                <Icon className="size-3.5 text-muted-foreground" /><span className="font-medium">{when(t.scheduled_for)}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_STYLE[t.status])}>{STATUS_LABEL[t.status]}</span>
                {t.reason && t.status !== "held" && <span className="text-xs text-muted-foreground">{REASON_LABEL[t.reason] ?? t.reason}</span>}
              </div>
              {t.body_preview && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">“{t.body_preview}”</p>}
            </li>
          ); })}
        </ol>
      )}
      {d.lastDave && <p className="rounded-lg bg-muted/50 p-2 text-xs"><span className="font-semibold">Last D.A.I.V.E. message ({when(d.lastDave.created_at)}):</span> {d.lastDave.body}</p>}

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (req.trim().length < 3) return; act(requestFn({ data: { dealershipId, customerId, request: req.trim() } }), "Request sent to your manager"); setReq(""); }}>
        <Input value={req} onChange={(e) => setReq(e.target.value)} placeholder="Ask manager to change this follow-up…" maxLength={500} aria-label="Follow-up change request" />
        <Button size="sm" type="submit" variant="secondary"><Send className="size-3.5" />Request</Button>
      </form>
    </div>
  );
}
