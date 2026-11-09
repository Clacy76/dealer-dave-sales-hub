import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi } from "vitest";
import { SpotlightPhoto } from "./SpotlightPhoto";
import { signedPhotoUrls } from "@/lib/inventory/queries";
vi.mock("@/lib/inventory/queries", () => ({ signedPhotoUrls: vi.fn() }));
function mount(path: string | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}><SpotlightPhoto path={path} title="2021 Honda Accord EX-L" testInventory={false} /></QueryClientProvider>);
}
describe("photo load recovery", () => {
  it("does not request a substitute for a missing photograph", () => {
    vi.mocked(signedPhotoUrls).mockClear(); mount(null);
    expect(screen.queryByRole("img")).toBeNull();
    expect(signedPhotoUrls).not.toHaveBeenCalled();
  });
  it("refreshes a failed signed URL once then stops on a broken object", async () => {
    vi.mocked(signedPhotoUrls).mockReset().mockResolvedValueOnce({exact:"https://example.test/expired"}).mockResolvedValueOnce({exact:"https://example.test/fresh"});
    mount("exact");
    await waitFor(() => expect(screen.getByRole("img").getAttribute("src")).toBe("https://example.test/expired"));
    fireEvent.error(screen.getByRole("img"));
    await waitFor(() => expect(screen.getByRole("img").getAttribute("src")).toBe("https://example.test/fresh"));
    fireEvent.error(screen.getByRole("img"));
    await waitFor(() => expect(screen.queryByRole("img")).toBeNull());
    expect(signedPhotoUrls).toHaveBeenCalledTimes(2);
  });
  it("shows the exact image only after a successful load", async () => {
    vi.mocked(signedPhotoUrls).mockReset().mockResolvedValue({exact:"https://example.test/exact"});mount("exact");
    const image=await screen.findByRole("img");fireEvent.load(image);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(image.getAttribute("src")).toBe("https://example.test/exact");
  });
});