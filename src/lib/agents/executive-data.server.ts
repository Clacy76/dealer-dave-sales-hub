import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { canUseExecutive } from "./access";
import { resolveExecutiveTool } from "./executive";
import { academyLaunch } from "@/lib/academy/launch";
import { readGamePlanContext } from '@/lib/game-plan/context.server';
export async function readExecutiveData(sb: SupabaseClient<Database>, userId: string, data: { dealershipId: string; message: string; dayStart: string; dayEnd: string }) {
    
    if (!await canUseExecutive(sb, userId, data.dealershipId)) throw new Error("Not authorized for this dealership.");
    if (Date.parse(data.dayEnd) <= Date.parse(data.dayStart) || Date.parse(data.dayEnd) - Date.parse(data.dayStart) > 26 * 3600000) throw new Error("Invalid day range.");
    const tool = resolveExecutiveTool(data.message);
    const academy = tool === "academy" ? academyLaunch() : null;
    const [vehicles, conversations, appointments, customers, dealer] = await Promise.all([
      ["inventory", "marketing", "qr"].includes(tool) ? sb.from("vehicles").select("id, year, make, model, trim_level, stock_number, vin, price, status, vehicle_photos(storage_path, approved, caption, position)").eq("dealership_id", data.dealershipId).order("created_at", { ascending: false }).limit(500) : { data: [], error: null },
      tool === "activity" ? sb.from("conversations").select("id, customer_id, channel, status, handoff_status, handoff_reason, last_message_at, customer:customers(first_name, last_name, source)").eq("dealership_id", data.dealershipId).neq("status", "closed").order("last_message_at", { ascending: false }).limit(30) : { data: [], error: null },
      tool === "appointments" ? sb.from("appointments").select("id, kind, starts_at, status, customer:customers(first_name, last_name)").eq("dealership_id", data.dealershipId).gte("starts_at", data.dayStart).lt("starts_at", data.dayEnd).order("starts_at").limit(50) : { data: [], error: null },
      ["pipeline", "followup", "schedule"].includes(tool) ? sb.from("customers").select("id, first_name, last_name, status").eq("dealership_id", data.dealershipId).order("created_at", { ascending: false }).limit(500) : { data: [], error: null },
      sb.from("dealerships").select("name").eq("id", data.dealershipId).single(),
    ]);
    for (const r of [vehicles, conversations, appointments, customers, dealer]) if (r.error) throw new Error("Couldn't read authorized workspace data. Please retry.");
    let team: { active: number; pending: { email: string; role: string }[]; canInvite: boolean } | null = null;
    if (tool === "team") {
      const [m, i] = await Promise.all([
        sb.from("memberships").select("active").eq("dealership_id", data.dealershipId),
        sb.from("invitations").select("email, role, accepted_at, expires_at").eq("dealership_id", data.dealershipId).is("accepted_at", null).gt("expires_at", new Date().toISOString()).limit(50),
      ]);
      const { data: canInvite } = await sb.rpc("has_dealership_role", { _user_id: userId, _dealership_id: data.dealershipId, _roles: ["owner", "sales_manager"] });
      team = { active: (m.data ?? []).filter(x => x.active).length, pending: (i.data ?? []).map(x => ({ email: x.email, role: x.role })), canInvite: !!canInvite };
    }
    const daily_game_plan = await readGamePlanContext(sb, data.dealershipId);
    return { tool, academy, team, daily_game_plan, vehicles: vehicles.data ?? [], conversations: conversations.data ?? [], appointments: appointments.data ?? [], customers: customers.data ?? [], testInventory: /\btest data\b|\bsynthetic\b/i.test(dealer.data?.name ?? "") };
}
