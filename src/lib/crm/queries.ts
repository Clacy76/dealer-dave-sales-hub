import {assistantDisplayName} from '@/lib/assistant-brand';
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const LEAD_STATUSES = ["new", "contacted", "qualified", "appointment", "negotiating", "sold", "lost"] as const;
export const LEAD_SOURCES = ["walk_in", "phone", "website", "qr_scan", "referral", "dave", "other"] as const;
export const CHANNELS: Record<string, string> = { in_person: "In person", phone: "Phone call", web_chat: "Web chat", email_logged: "Email (logged manually)", sms_logged: "Text (logged manually)" };
export const label = (s: string) => /^(?:dave|daive|d\.a\.v\.e\.?|d\.a\.i\.v\.e\.?)$/i.test(s) ? assistantDisplayName(s) : s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
export const customerName = (c: { first_name: string; last_name: string | null } | null | undefined) => c ? `${c.first_name} ${c.last_name ?? ""}`.trim() : "Unknown";

export const customersQuery = (d: string) => queryOptions({
  queryKey: ["customers", d],
  queryFn: async () => {
    const { data, error } = await supabase.from("customers").select("*").eq("dealership_id", d).order("created_at", { ascending: false });
    if (error) throw error; return data;
  },
});
export const conversationsQuery = (d: string) => queryOptions({
  queryKey: ["conversations", d],
  queryFn: async () => {
    const { data, error } = await supabase.from("conversations").select("*, customer:customers(id, first_name, last_name, phone, email, status, vehicle_id)").eq("dealership_id", d).order("last_message_at", { ascending: false });
    if (error) throw error; return data;
  },
});
export const messagesQuery = (conversationId: string) => queryOptions({
  queryKey: ["messages", conversationId],
  queryFn: async () => {
    const { data, error } = await supabase.from("conversation_messages").select("*").eq("conversation_id", conversationId).order("created_at");
    if (error) throw error; return data;
  },
});
export const dealsQuery = (d: string) => queryOptions({
  queryKey: ["deals", d],
  queryFn: async () => {
    const { data, error } = await supabase.from("deals").select("*, customer:customers(first_name, last_name), vehicle:vehicles(year, make, model, trim_level, stock_number, price)").eq("dealership_id", d).order("updated_at", { ascending: false });
    if (error) throw error; return data;
  },
});
export const lendersQuery = (d: string) => queryOptions({
  queryKey: ["lenders", d],
  queryFn: async () => {
    const { data, error } = await supabase.from("lenders").select("*").eq("dealership_id", d).order("name");
    if (error) throw error; return data;
  },
});
export const dealSettingsQuery = (d: string) => queryOptions({
  queryKey: ["deal-settings", d],
  queryFn: async () => {
    const { data, error } = await supabase.from("dealer_deal_settings").select("*").eq("dealership_id", d).maybeSingle();
    if (error) throw error; return data;
  },
});
