import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canUseAgent } from "./access";
import { resolveExecutiveTool } from "./executive";

/** Read-only tool boundary. No provider, service role, outbound or customer writes. */
export const executiveRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ dealershipId: z.string().uuid(), message: z.string().trim().min(1).max(2000), dayStart: z.string().datetime(), dayEnd: z.string().datetime() }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    if (!await canUseAgent(sb, context.userId, data.dealershipId, "sales")) throw new Error("Not authorized for this dealership.");
    if (Date.parse(data.dayEnd) <= Date.parse(data.dayStart) || Date.parse(data.dayEnd) - Date.parse(data.dayStart) > 26 * 3600000) throw new Error("Invalid day range.");
    const tool = resolveExecutiveTool(data.message);
    const [vehicles, conversations, appointments, customers, dealer] = await Promise.all([
      ["inventory", "marketing", "qr"].includes(tool) ? sb.from("vehicles").select("id, year, make, model, trim_level, stock_number, vin, price, status, vehicle_photos(storage_path, approved, caption, position)").eq("dealership_id", data.dealershipId).order("created_at", { ascending: false }).limit(500) : { data: [], error: null },
      tool === "activity" ? sb.from("conversations").select("id, customer_id, channel, status, handoff_status, handoff_reason, last_message_at, customer:customers(first_name, last_name, source)").eq("dealership_id", data.dealershipId).neq("status", "closed").order("last_message_at", { ascending: false }).limit(30) : { data: [], error: null },
      tool === "appointments" ? sb.from("appointments").select("id, kind, starts_at, status, customer:customers(first_name, last_name)").eq("dealership_id", data.dealershipId).gte("starts_at", data.dayStart).lt("starts_at", data.dayEnd).order("starts_at").limit(50) : { data: [], error: null },
      ["pipeline", "followup", "schedule"].includes(tool) ? sb.from("customers").select("id, first_name, last_name, status").eq("dealership_id", data.dealershipId).order("created_at", { ascending: false }).limit(500) : { data: [], error: null },
      sb.from("dealerships").select("name").eq("id", data.dealershipId).single(),
    ]);
    for (const r of [vehicles, conversations, appointments, customers, dealer]) if (r.error) throw new Error("Couldn't read authorized workspace data. Please retry.");
    return { tool, vehicles: vehicles.data ?? [], conversations: conversations.data ?? [], appointments: appointments.data ?? [], customers: customers.data ?? [], testInventory: /\btest data\b|\bsynthetic\b/i.test(dealer.data?.name ?? "") };
  });