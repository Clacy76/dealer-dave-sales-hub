import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LAYOUT, moveBlock } from "@/lib/dashboard-layout";
import { useDashLayout } from "./useDashLayout";

const store = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/dashboard-settings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/dashboard-settings")>();
  return { ...actual, loadDashboard: store.load, saveDashboard: store.save };
});
beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); store.load.mockResolvedValue(null); store.save.mockResolvedValue(undefined); });
afterEach(cleanup);

describe("saved dashboard settings", () => {
  it("restores arrangement and stacked scoreboard after signing back in without device storage", async () => {
    const saved = { ...moveBlock(DEFAULT_LAYOUT, "spotlight", "side", 0), stackKpis: true };
    store.load.mockResolvedValue(saved);
    const first = renderHook(() => useDashLayout("owner", "d"));
    await waitFor(() => expect(first.result.current.status).toBe("saved"));
    first.unmount(); localStorage.clear();
    const again = renderHook(() => useDashLayout("owner", "d"));
    await waitFor(() => expect(again.result.current.layout.side[0]).toBe("spotlight"));
    expect(again.result.current.layout.stackKpis).toBe(true);
  });
  it("saves scoreboard choice and box positions together to the signed-in account", async () => {
    const { result } = renderHook(() => useDashLayout("owner", "d"));
    await waitFor(() => expect(result.current.status).toBe("saved"));
    const next = { ...moveBlock(DEFAULT_LAYOUT, "activity", "main", 0), stackKpis: true };
    act(() => result.current.update(next));
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(store.save).toHaveBeenCalledWith("owner", "d", next);
  });
  it("does not report a failed account save as saved", async () => {
    store.save.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useDashLayout("owner", "c"));
    await waitFor(() => expect(result.current.status).toBe("saved"));
    act(() => result.current.update({ ...DEFAULT_LAYOUT, stackKpis: true }));
    await waitFor(() => expect(result.current.status).toBe("error"));
  });
  it("migrates an existing device layout without resetting its scoreboard", async () => {
    localStorage.setItem("dashLayout:v1:d:owner", JSON.stringify({ ...DEFAULT_LAYOUT, stackKpis: true }));
    const { result } = renderHook(() => useDashLayout("owner", "d"));
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(store.save).toHaveBeenCalledWith("owner", "d", { ...DEFAULT_LAYOUT, stackKpis: true });
  });
  it("keeps salesperson and management layouts separate", async () => {
    store.load.mockImplementation(async (_user, scope) => ({ ...DEFAULT_LAYOUT, stackKpis: scope === "d" }));
    const { result, rerender } = renderHook(({ scope }) => useDashLayout("owner", scope), { initialProps: { scope: "d" } });
    await waitFor(() => expect(result.current.layout.stackKpis).toBe(true));
    rerender({ scope: "c" });
    await waitFor(() => expect(result.current.layout.stackKpis).toBe(false));
  });
  it("waits for an in-flight save before loading so a remount never snaps back", async () => {
    let finishSave: () => void = () => {};
    store.save.mockImplementation(() => new Promise<void>((res) => { finishSave = res; }));
    const first = renderHook(() => useDashLayout("owner", "d"));
    await waitFor(() => expect(first.result.current.status).toBe("saved"));
    const moved = moveBlock(DEFAULT_LAYOUT, "quick", "main", 0);
    act(() => first.result.current.update(moved));
    first.unmount(); localStorage.clear();
    store.load.mockImplementation(async () => DEFAULT_LAYOUT);
    const again = renderHook(() => useDashLayout("owner", "d"));
    finishSave();
    await waitFor(() => expect(again.result.current.layout.main[0]).toBe("quick"));
  });
});
