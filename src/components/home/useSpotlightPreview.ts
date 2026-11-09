import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type Lead = { id: string; first_name: string; last_name: string | null; status: string; vehicle_id: string | null; source: string; created_at: string };

/** Tapping an activity row previews that conversation's customer (read under RLS) in the spotlight; it never claims. */
export function useSpotlightPreview() {
  const [previewConv, setPreviewConv] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["spotlight-preview", previewConv], enabled: !!previewConv, queryFn: async () => {
    const { data, error } = await supabase.from("conversations").select("customers(id, first_name, last_name, status, vehicle_id, source, created_at)").eq("id", previewConv!).maybeSingle();
    if (error) throw error;
    return (data?.customers as Lead | null) ?? null;
  } });
  const preview = previewConv ? { lead: q.data ?? null, loading: q.isLoading, onClear: () => setPreviewConv(null) } : null;
  return { previewConv, setPreviewConv, preview };
}
