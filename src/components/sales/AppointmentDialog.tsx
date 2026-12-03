import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { APPT_KINDS, TIMEZONES, zonedInputToIso, isoToZonedInput } from "@/lib/sales/sales";
import type { SalesCtx } from "./SalesShell";
import { F, selectCls } from "./ProspectList";

export type Appt = { id: string; prospect_id: string; rep_id: string; kind: string; starts_at: string; duration_minutes: number; timezone: string; notes: string | null; status: string };

/** Create (prospectId set, appt null) or edit/reschedule an appointment. Internal calendar only — no external events or invites. */
export function AppointmentDialog({ ctx, prospectId, appt, open, onOpenChange, onSaved }: { ctx: SalesCtx; prospectId: string; appt: Appt | null; open: boolean; onOpenChange: (o: boolean) => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const defTz = appt?.timezone ?? ((TIMEZONES as readonly string[]).includes(browserTz) ? browserTz : "America/Chicago");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? "");
    let starts: string; try { starts = zonedInputToIso(g("when"), g("tz")); } catch { toast.error("Choose a date and time"); return; }
    const row = { kind: g("kind"), starts_at: starts, timezone: g("tz"), duration_minutes: Number(g("duration")) || 30, notes: g("notes").trim() || null, rep_id: ctx.role === "manager" ? g("rep") || ctx.userId : appt?.rep_id ?? ctx.userId };
    if (appt && row.rep_id !== appt.rep_id && !window.confirm("Change this appointment's assigned salesperson?")) return;
    setBusy(true);
    const r = appt ? await supabase.from("diq_sales_appointments").update({ ...row, status: "scheduled" }).eq("id", appt.id)
      : await supabase.from("diq_sales_appointments").insert({ ...row, prospect_id: prospectId, created_by: ctx.userId });
    setBusy(false);
    if (r.error) { toast.error(r.error.message); return; }
    toast.success(appt ? "Appointment updated" : "Appointment scheduled"); onSaved(); onOpenChange(false);
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>{appt ? "Edit / reschedule" : "Schedule appointment"}</DialogTitle></DialogHeader>
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" key={appt?.id ?? "new"}>
      <div className="grid gap-1"><Label htmlFor="kind">Type</Label><select id="kind" name="kind" defaultValue={appt?.kind ?? "demo"} className={selectCls}>{APPT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></div>
      <F name="duration" label="Minutes" type="number" min={5} max={480} defaultValue={appt?.duration_minutes ?? 30} />
      <F name="when" label="Date & time" type="datetime-local" required defaultValue={appt ? isoToZonedInput(appt.starts_at, defTz) : ""} />
      <div className="grid gap-1"><Label htmlFor="tz">Timezone</Label><select id="tz" name="tz" defaultValue={defTz} className={selectCls}>{TIMEZONES.map((t) => <option key={t} value={t}>{t.replace("America/", "").replace("_", " ")}</option>)}</select></div>
      {ctx.role === "manager" && <div className="grid gap-1 sm:col-span-2"><Label htmlFor="rep">Rep</Label><select id="rep" name="rep" defaultValue={appt?.rep_id ?? ctx.userId} className={selectCls}>{!ctx.staff.some(s => s.user_id === (appt?.rep_id ?? ctx.userId)) && <option value={appt?.rep_id ?? ctx.userId}>Current assigned rep (not in this directory)</option>}{ctx.staff.filter(s => s.active || s.user_id === appt?.rep_id).map((s) => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select></div>}
      <div className="grid gap-1 sm:col-span-2"><Label htmlFor="notes">Notes</Label><Textarea id="notes" name="notes" defaultValue={appt?.notes ?? ""} maxLength={2000} /></div>
      <p className="text-xs text-muted-foreground sm:col-span-2">Saved to the DealerIQ Sales calendar only. No invite or outside calendar event is sent.</p>
      <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Close</Button><Button disabled={busy}>Save</Button></div>
    </form></DialogContent></Dialog>;
}

export async function setApptStatus(id: string, status: "cancelled" | "completed") {
  const r = await supabase.from("diq_sales_appointments").update({ status }).eq("id", id);
  if (r.error) toast.error(r.error.message); else toast.success(status === "cancelled" ? "Appointment cancelled" : "Marked completed");
  return !r.error;
}
