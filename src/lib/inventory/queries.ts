import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Vehicle = Database["public"]["Tables"]["vehicles"]["Row"];
export type VehiclePhoto = Database["public"]["Tables"]["vehicle_photos"]["Row"];
export type VehicleCarfaxReport = Database["public"]["Tables"]["vehicle_carfax_reports"]["Row"];

export const STATUS_LABELS: Record<string, string> = {
  available: "Available", pending: "Pending", sold: "Sold", in_transit: "In transit", hidden: "Hidden",
};
export const CONDITION_LABELS: Record<string, string> = { new: "New", used: "Used", cpo: "Certified" };

export const vehicleTitle = (v: Pick<Vehicle, "year" | "make" | "model" | "trim_level">) =>
  [v.year, v.make, v.model, v.trim_level].filter(Boolean).join(" ") || "Untitled vehicle";

export const money = (n: number | null) =>
  n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export const vehiclesQuery = (dealershipId: string) =>
  queryOptions({
    queryKey: ["vehicles", dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicles")
        .select("*, vehicle_photos(id, storage_path, position, approved, caption)")
        .eq("dealership_id", dealershipId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const vehicleQuery = (id: string) =>
  queryOptions({
    queryKey: ["vehicle", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("vehicles").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const vehiclePhotosQuery = (vehicleId: string) =>
  queryOptions({
    queryKey: ["vehicle-photos", vehicleId],
    queryFn: async () => {
      const { data, error } = await supabase.from("vehicle_photos").select("*").eq("vehicle_id", vehicleId).order("position");
      if (error) throw error;
      return data;
    },
  });

export const carfaxReportsQuery = (vehicleId: string) =>
  queryOptions({
    queryKey: ["vehicle-carfax-reports", vehicleId],
    queryFn: async () => {
      const { data, error } = await supabase.from("vehicle_carfax_reports").select("*").eq("vehicle_id", vehicleId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const importsQuery = (dealershipId: string) =>
  queryOptions({
    queryKey: ["inventory-imports", dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase.from("inventory_imports").select("*").eq("dealership_id", dealershipId)
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
  });

export const conflictsQuery = (dealershipId: string) =>
  queryOptions({
    queryKey: ["inventory-conflicts", dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase.from("inventory_conflicts").select("*").eq("dealership_id", dealershipId)
        .eq("status", "open").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

/** Signed URLs for private photos (5 minutes, limits access after membership removal). Public approved display arrives with Phase 3 vehicle pages. */
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from("vehicle-photos").createSignedUrls(paths, 300);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

export const canEditInventory = (roles: string[]) =>
  roles.some((r) => r === "owner" || r === "sales_manager" || r === "inventory_staff");
