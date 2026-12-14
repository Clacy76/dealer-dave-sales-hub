import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({ patch: vi.fn(async (_id: string, patch: (v: object) => object) => patch({ palette: "forest", dashboardLayouts: { d: {} } })), read: vi.fn(async () => ({ data: { ui_prefs: {} }, error: null })) }));
vi.mock("@/lib/dashboard-settings", () => ({ patchAccountPrefs: mocks.patch }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ single: mocks.read }) }) }) } }));
import { SocialProfileLinks } from "@/components/cards/SocialProfileLinks";
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function mount() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SocialProfileLinks userId="signed-in-user" /></QueryClientProvider>); }
describe("own social profile links", () => {
  it("saves only links for this person, preserving appearance and layout", async () => {
    mount();
    await screen.findByLabelText("Facebook profile link");
    fireEvent.change(screen.getByLabelText("Facebook profile link"), { target: { value: "https://facebook.com/my-profile" } });
    fireEvent.click(screen.getByRole("button", { name: "Save social links" }));
    await screen.findByText("Social profile links saved. Posting is not connected.");
    expect(mocks.patch).toHaveBeenCalledWith("signed-in-user", expect.any(Function));
    expect(await mocks.patch.mock.results[0]?.value).toEqual({ palette: "forest", dashboardLayouts: { d: {} }, socialLinks: { facebook: "https://facebook.com/my-profile", instagram: "", linkedin: "" } });
    expect(screen.getByRole("link", { name: "Open Facebook profile" })).toHaveAttribute("href", "https://facebook.com/my-profile");
  });
  it("rejects lookalike providers without saving", async () => {
    mount(); await screen.findByLabelText("Facebook profile link");
    fireEvent.change(screen.getByLabelText("Facebook profile link"), { target: { value: "https://facebook.com.evil.test/me" } });
    fireEvent.click(screen.getByRole("button", { name: "Save social links" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("valid HTTPS Facebook"));
    expect(mocks.patch).not.toHaveBeenCalled();
  });
  it("shows failed saves without claiming success", async () => {
    mocks.patch.mockRejectedValueOnce(new Error("Save rejected"));
    mount(); await screen.findByLabelText("Facebook profile link");
    fireEvent.click(screen.getByRole("button", { name: "Save social links" }));
    await screen.findByText("Save rejected");
    expect(screen.queryByText("Social profile links saved. Posting is not connected.")).not.toBeInTheDocument();
  });
});