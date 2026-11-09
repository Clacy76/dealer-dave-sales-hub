import { supabase } from "@/integrations/supabase/client";
import { normalizeLayout, type DashLayout } from "./dashboard-layout";

export function savedDashboard(prefs: unknown, scope: string): DashLayout | null {
  if (!prefs || typeof prefs !== "object") return null;
  const layouts = (prefs as Record<string, unknown>).dashboardLayouts;
  if (!layouts || typeof layouts !== "object") return null;
  const raw = (layouts as Record<string, unknown>)[scope];
  return raw && typeof raw === "object" ? normalizeLayout(raw) : null;
}

export async function loadDashboard(userId: string, scope: string) {
  const { data, error } = await supabase.from("profiles").select("ui_prefs").eq("id", userId).single();
  if (error) throw error;
  return savedDashboard(data.ui_prefs, scope);
}

// Serialize rapid moves so an older network response cannot overwrite the final arrangement.
let pending: Promise<unknown> = Promise.resolve();
export function saveDashboard(userId: string, scope: string, layout: DashLayout): Promise<void> {
  const save = pending.catch(() => {}).then(async () => {
    const { data, error } = await supabase.from("profiles").select("ui_prefs").eq("id", userId).single();
    if (error) throw error;
    const prefs = data.ui_prefs && typeof data.ui_prefs === "object" && !Array.isArray(data.ui_prefs) ? data.ui_prefs : {};
    const old = prefs.dashboardLayouts;
    const layouts = old && typeof old === "object" && !Array.isArray(old) ? old : {};
    const result = await supabase.from("profiles").update({ ui_prefs: {
      ...prefs, dashboardLayouts: { ...layouts, [scope]: layout },
    } }).eq("id", userId).select("id").single();
    if (result.error) throw result.error;
  });
  pending = save;
  return save;
}