import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { teamQuery } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { APPOINTMENT_KINDS, sameDay, startOfWeek, weekDays, type AppointmentKind } from "@/lib/calendar/week";
import { BookAppointmentForm } from "./BookAppointmentForm";

const SOURCE: Record<string, string> = { dave: "Booked by D.A.V.E.", assistant: "Booked by assistant", copilot: "Booked by assistant" };

export function AppointmentCalendar({ dealershipId, manager }: { dealershipId: string; manager: boolean }) {
  const qc = useQueryClient();
  const [week, setWeek] = useState(() => startOfWeek(new Date()));
  const [booking, setBooking] = useState(false);
  const days = useMemo(() => weekDays(week), [week]);
  const end = new Date(week.getFullYear(), week.getMonth(), week.getDate() + 7);
  const appts = useQuery({ queryKey: ["appointments", dealershipId, week.toISOString()], refetchInterval: 30000, queryFn: async () => {
    const { data, error } = await supabase.from("appointments").select("id, kind, starts_at, ends_at, status, source, notes, assigned_to, customer_id, arrival_confirmed_at, customer:customers(first_name, last_name, phone)").eq("dealership_id", dealershipId).gte("starts_at", week.toISOString()).lt("starts_at", end.toISOString()).order("starts_at");
    if (error) throw error; return data;
  } });
  const team = useQuery({ ...teamQuery(dealershipId), enabled: manager });
  const nameOf = (id: string) => { const m = team.data?.find(t => t.user_id === id); return m?.profile?.full_name || m?.profile?.email; };
  async function setStatus(id: string, status: string) {
    await supabase.from("appointments").update({ status }).eq("id", id);
    void qc.invalidateQueries({ queryKey: ["appointments", dealershipId] });
  }
  const shift = (n: number) => setWeek(new Date(week.getFullYear(), week.getMonth(), week.getDate() + n));
  const today = new Date();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous week" onClick={() => shift(-7)}><ChevronLeft className="size-4" /></Button>
        <Button variant="outline" size="sm" onClick={() => setWeek(startOfWeek(new Date()))}>This week</Button>
        <Button variant="outline" size="icon" aria-label="Next week" onClick={() => shift(7)}><ChevronRight className="size-4" /></Button>
        <p className="font-semibold">{days[0]!.toLocaleDateString([], { month: "short", day: "numeric" })} – {days[6]!.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}</p>
        <Button className="ms-auto" onClick={() => setBooking(true)}><Plus className="size-4" />Book appointment</Button>
      </div>
      {appts.isError && <p role="alert" className="text-sm text-destructive">Couldn't load appointments. <Button variant="ghost" size="sm" onClick={() => void appts.refetch()}>Retry</Button></p>}
      <div data-crm-surface="calendar" className="grid gap-3 md:grid-cols-7">
        {days.map(d => {
          const list = (appts.data ?? []).filter(a => sameDay(new Date(a.starts_at), d));
          return (
            <Card key={d.toISOString()} className={`min-h-32 p-2 ${sameDay(d, today) ? "ring-2 ring-primary" : ""}`}>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{d.toLocaleDateString([], { weekday: "short" })} <span className="text-foreground">{d.getDate()}</span></p>
              {!list.length && !appts.isLoading && <p className="text-xs text-muted-foreground">Open</p>}
              <ul className="space-y-2">
                {list.map(a => (
                  <li data-crm-surface="entry" key={a.id} className={`rounded-md border bg-card p-2 text-xs ${a.status === "cancelled" ? "opacity-50 line-through" : ""}`}>
                    <p className="font-semibold">{new Date(a.starts_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
                    <Link to="/d/$dealershipId/leads/$customerId" params={{ dealershipId, customerId: a.customer_id }} className="block font-medium text-primary underline-offset-2 hover:underline">{a.customer?.first_name ?? "Customer"} {a.customer?.last_name ?? ""}</Link>
                    <p>{APPOINTMENT_KINDS[a.kind as AppointmentKind] ?? a.kind}</p>
                    {manager && nameOf(a.assigned_to) && <p className="text-muted-foreground">{nameOf(a.assigned_to)}</p>}
                    {SOURCE[a.source] && <Badge variant="secondary" className="mt-1">{SOURCE[a.source]}</Badge>}
                    {a.status !== "scheduled" && <p className="mt-1 capitalize text-muted-foreground">{a.status.replace("_", " ")}</p>}
                    {a.status === "completed" && a.kind !== "phone" && !a.arrival_confirmed_at && <p className="text-muted-foreground">League points count after a manager confirms</p>}
                    {a.status === "scheduled" && <div className="mt-1 flex flex-wrap gap-1">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void setStatus(a.id, "completed")}>Done</Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void setStatus(a.id, "no_show")}>No-show</Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void setStatus(a.id, "cancelled")}>Cancel</Button>
                    </div>}
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
      <Sheet open={booking} onOpenChange={setBooking}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle>Book appointment</SheetTitle><SheetDescription>{manager ? "Assign to any salesperson." : "Booked for you with one of your customers."}</SheetDescription></SheetHeader>
          <div className="py-4"><BookAppointmentForm dealershipId={dealershipId} manager={manager} /></div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
