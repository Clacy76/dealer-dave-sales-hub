import { describe, it, expect, vi } from "vitest";
import { academyLaunch } from "@/lib/academy/launch";
import { resolveExecutiveTool } from "./executive";
import { readExecutiveData } from "./executive-data.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

describe("Academy authorized navigation", () => {
  it.each(["Open Academy", "What course am I enrolled in?", "last completed lesson", "my certifications", "training progress"])("routes %s to a real action", message => {
    expect(resolveExecutiveTool(message)).toBe("academy");
    expect(academyLaunch().url).toBe("https://academy.dealeriq.co");
  });
  it("never invents progress or passes a token", () => {
    expect(academyLaunch().progress).toBeNull();
    expect(academyLaunch().connected).toBe(false);
    expect(new URL(academyLaunch().url).search).toBe("");
  });
  it("denies an unauthorized dealership before any reads", async () => {
    const from=vi.fn();
    const client={rpc:vi.fn().mockResolvedValue({data:false,error:null}),from} as unknown as SupabaseClient<Database>;
    await expect(readExecutiveData(client,"rep",{dealershipId:"other",message:"Academy",dayStart:"2026-11-12T00:00:00Z",dayEnd:"2026-11-13T00:00:00Z"})).rejects.toThrow("Not authorized");
    expect(from).not.toHaveBeenCalled();
  });
});