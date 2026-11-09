import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { teamQuery } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { APPOINTMENT_KINDS, bookingWindow, type AppointmentKind } from "@/lib/calendar/week";

const sel = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

/** Books one appointment under the signed-in user's permissions; requires an explicit confirm step. */
export function BookAppointmentForm({ dealershipId, manager, defaultCustomerId, source = "manual", onBooked }: {
  dealershipId: string; manager: boolean; defaultCustomerId?: string | undefined; source?: "manual" | "assistant"; onBooked?: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const today = new Date(Date.now() + 86400000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const [f, setF] = useState({ customer: defaultCustomerId ?? "", kind: "test_drive" as AppointmentKind, date: `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`, time: "10:00", minutes: 45, assigned: user?.id ?? "", notes: "" });
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const customers = useQuery({ queryKey: ["calendar-customers", dealershipId], queryFn: async () => {
    const { data, error } = await supabase.from("customers").select("id, first_name, last_name, assigned_to").eq("dealership_id", dealershipId).order("created_at", { ascending: false }).limit(500);
    if (error) throw error; return data;
  } });
  const team = useQuery({ ...teamQuery(dealershipId), enabled: manager });
  const set = (p: Partial<typeof f>) => { setF({ ...f, ...p }); setReview(false); setMsg(null); };
  const win = bookingWindow(f.date, f.time, f.minutes);
  const cust = customers.data?.find(c => c.id === f.customer);

  async function confirm() {
    if ("error" in win || !cust || !user) return;
    setBusy(true);
    const { error } = await supabase.from("appointments").insert({
      dealership_id: dealershipId, customer_id: cust.id, assigned_to: manager ? (f.assigned || user.id) : user.id,
      kind: f.kind, starts_at: win.starts.toISOString(), ends_at: win.ends.toISOString(), notes: f.notes.trim() || null, source,
    });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: "Couldn't book this appointment. You may not have access to this customer. Nothing was saved." }); return; }
    setMsg({ ok: true, text: `Booked ${APPOINTMENT_KINDS[f.kind].toLowerCase()} with ${cust.first_name} on ${win.starts.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.` });
    setReview(false);
    void qc.invalidateQueries({ queryKey: ["appointments", dealershipId] });
    onBooked?.();
  }

  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); setReview(true); }}>
      <label className="space-y-1 text-xs font-medium sm:col-span-2">Customer
        <select required className={sel} value={f.customer} onChange={e => set({ customer: e.target.value })}>
          <option value="">{customers.isLoading ? "Loading…" : "Choose a customer"}</option>
          {customers.data?.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name ?? ""}</option>)}
        </select></label>
      <label className="space-y-1 text-xs font-medium">Type
        <select className={sel} value={f.kind} onChange={e => set({ kind: e.target.value as AppointmentKind })}>
          {Object.entries(APPOINTMENT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
      <label className="space-y-1 text-xs font-medium">Length
        <select className={sel} value={f.minutes} onChange={e => set({ minutes: Number(e.target.value) })}>
          {[15, 30, 45, 60, 90, 120].map(m => <option key={m} value={m}>{m} min</option>)}
        </select></label>
      <label className="space-y-1 text-xs font-medium">Date<Input type="date" required value={f.date} onChange={e => set({ date: e.target.value })} /></label>
      <label className="space-y-1 text-xs font-medium">Time<Input type="time" required value={f.time} onChange={e => set({ time: e.target.value })} /></label>
      {manager && <label className="space-y-1 text-xs font-medium sm:col-span-2">Salesperson
        <select className={sel} value={f.assigned} onChange={e => set({ assigned: e.target.value })}>
          {team.data?.filter(m => m.active).map(m => <option key={m.id} value={m.user_id}>{m.profile?.full_name || m.profile?.email || "Team member"}{m.user_id === user?.id ? " (me)" : ""}</option>)}
        </select></label>}
      <label className="space-y-1 text-xs font-medium sm:col-span-2">Notes<Input maxLength={1000} value={f.notes} onChange={e => set({ notes: e.target.value })} placeholder="Optional" /></label>
      {"error" in win && <p role="alert" className="text-xs text-destructive sm:col-span-2">{win.error}</p>}
      {!review && <Button type="submit" variant="outline" className="sm:col-span-2" disabled={"error" in win || !f.customer}>Review appointment</Button>}
      {review && cust && !("error" in win) && <div className="rounded-md border-s-2 border-primary bg-muted/50 p-3 sm:col-span-2">
        <p className="text-sm font-semibold">{APPOINTMENT_KINDS[f.kind]} · {cust.first_name} {cust.last_name ?? ""}</p>
        <p className="text-sm">{win.starts.toLocaleString([], { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} – {win.ends.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
        <p className="mt-1 text-xs text-muted-foreground">Confirming saves it to the calendar and alerts managers and the assigned salesperson. The customer is not messaged.</p>
        <div className="mt-2 flex gap-2"><Button type="button" size="sm" disabled={busy} onClick={() => void confirm()}>{busy ? "Booking…" : "Confirm booking"}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setReview(false)}>Edit</Button></div>
      </div>}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm sm:col-span-2 ${msg.ok ? "text-primary" : "text-destructive"}`}>{msg.text}</p>}
    </form>
  );
}
