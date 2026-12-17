import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePrivateTradePhotos } from "./use-private-trade-photos";

const mocks = vi.hoisted(() => ({ download: vi.fn(), sign: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ download: mocks.download, createSignedUrls: mocks.sign }) } } }));

beforeEach(() => {
  mocks.download.mockReset();
  mocks.sign.mockReset();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:private-photo");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("permission-checked trade-in photo downloads", () => {
  it("downloads as the current user and cleans up local links on unmount", async () => {
    const blob = new Blob(["image"], { type: "image/jpeg" });
    mocks.download.mockResolvedValue({ data: blob, error: null });
    const paths = ["dealer/shopper/photo.jpg"];
    const { result, unmount } = renderHook(() => usePrivateTradePhotos(paths));
    await waitFor(() => expect(result.current.urls[paths[0]!]).toBe("blob:private-photo"));
    expect(mocks.download).toHaveBeenCalledWith(paths[0]);
    expect(mocks.sign).not.toHaveBeenCalled();
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:private-photo");
  });
  it("never creates a link for a removed member or another tenant when storage refuses", async () => {
    mocks.download.mockResolvedValue({ data: null, error: { message: "Access denied" } });
    const paths = ["other-dealer/shopper/photo.jpg"];
    const { result } = renderHook(() => usePrivateTradePhotos(paths));
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.urls).toEqual({});
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("discards an in-flight download when the packet closes", async () => {
    let finish!: (result: { data: Blob; error: null }) => void;
    mocks.download.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const paths = ["dealer/shopper/photo.jpg"];
    const { unmount } = renderHook(() => usePrivateTradePhotos(paths));
    unmount();
    await act(async () => finish({ data: new Blob(["image"]), error: null }));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});