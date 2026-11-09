import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { DEFAULT_LAYOUT, moveBlock } from "./dashboard-layout";
import { loadDashboard, saveDashboard, setDbForTest } from "./dashboard-settings";

describe("dashboard account storage", () => {
  it("a page reload during a slow save loads the new arrangement, not the old one", async () => {
    let row: Record<string, unknown> = { dashboardLayouts: { d: DEFAULT_LAYOUT } };
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const fake = {
      from: () => ({
        select: () => ({ eq: () => ({ single: async () => ({ data: { ui_prefs: row }, error: null }) }) }),
        update: (v: { ui_prefs: Record<string, unknown> }) => ({ eq: () => ({ select: () => ({ single: async () => { await gate; row = v.ui_prefs; return { data: { id: "u" }, error: null }; } }) }) }),
      }),
    };
    setDbForTest(fake as never);
    const moved = moveBlock(DEFAULT_LAYOUT, "quick", "main", 0);
    const saving = saveDashboard("u", "d", moved);
    const loading = loadDashboard("u", "d");
    release();
    await saving;
    expect((await loading)?.main[0]).toBe("quick");
  });
});
