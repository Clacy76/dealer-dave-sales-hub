import { supabase } from "@/integrations/supabase/client";
// Injected in tests so load-vs-save ordering can be exercised without a database.
export let db = supabase;
export function setDbForTest(client: typeof supabase) { db = client; }
import { normalizeLayout, type DashLayout } from "./dashboard-layout";

export function savedDashboard(prefs: unknown, scope: string): DashLayout | null {
  if (!prefs || typeof prefs !== "object") return null;
  const layouts = (prefs as Record<string, unknown>)["dashboardLayouts"];
  if (!layouts || typeof layouts !== "object") return null;
  const raw = (layouts as Record<string, unknown>)[scope];
  return raw && typeof raw === "object" ? normalizeLayout(raw) : null;
}

export async function loadDashboard(userId: string, scope: string) {
  // Wait for any in-flight save (it survives page remounts) so a stale read never undoes the latest arrangement.
  await pending.catch(() => {});
  const { data, error } = await db.from("profiles").select("ui_prefs").eq("id", userId).single();
  if (error) throw error;
  return savedDashboard(data.ui_prefs, scope);
}

// Serialize rapid moves so an older network response cannot overwrite the final arrangement.
let pending: Promise<unknown> = Promise.resolve();
export function saveDashboard(userId: string, scope: string, layout: DashLayout): Promise<void> {
  return patchAccountPrefs(userId, (prefs) => {
    const old = prefs["dashboardLayouts"];
    const layouts = old && typeof old === "object" && !Array.isArray(old) ? old : {};
    return { ...prefs, dashboardLayouts: { ...layouts, [scope]: layout } };
  });
}

type PrefsObject = { [key: string]: import("@/integrations/supabase/types").Json | undefined };
export function patchAccountPrefs(userId: string, patch: (prefs: PrefsObject) => PrefsObject): Promise<void> {
  const save = pending.catch(() => {}).then(async () => {
    const { data, error } = await db.from("profiles").select("ui_prefs").eq("id", userId).single();
    if (error) throw error;
    const prefs = data.ui_prefs && typeof data.ui_prefs === "object" && !Array.isArray(data.ui_prefs) ? data.ui_prefs : {};
    const result = await db.from("profiles").update({ ui_prefs: patch(prefs) }).eq("id", userId).select("id").single();
    if (result.error) throw result.error;
  });
  pending = save;
  return save;
}