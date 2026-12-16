import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const m = vi.hoisted(() => ({ user: null as null | Record<string, unknown>, save: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: m.user, loading: false }) }));
vi.mock("@/lib/garage/garage.functions", () => ({ garageSave: "save", garageList: "list", garageNote: "note", garageRemove: "remove" }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: string) => (fn === "save" ? m.save : fn === "list" ? m.list : vi.fn()) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signInWithOtp: vi.fn(), verifyOtp: vi.fn() } } }));
vi.mock("@/components/legal/PolicyLinks", () => ({ PolicyLinks: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { toast } from "sonner";
import { GarageButton, GarageProvider, SaveToGarageButton } from "./Garage";

const TOKEN = "aaaaaaaaaaaaaaa1", OTHER = "aaaaaaaaaaaaaaa2";
const verified = { id: "u1", email: "shopper@example.com", email_confirmed_at: "2026-12-16T00:00:00Z", is_anonymous: false };
function Page() {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <GarageProvider storeToken={TOKEN} dealer="Fixture Store"><SaveToGarageButton token={TOKEN} title="2025 Fixture Sedan" /><SaveToGarageButton token={OTHER} title="2024 Fixture Truck" /><GarageButton /></GarageProvider>
  </QueryClientProvider>;
}

describe("My Garage on a vehicle page", () => {
  beforeEach(() => { m.user = null; m.save.mockReset().mockResolvedValue({ id: "g1", created: true }); m.list.mockReset().mockResolvedValue([]); sessionStorage.clear(); });

  it("carries a guest's chosen car through verification and saves it exactly once", async () => {
    const view = render(<Page />);
    fireEvent.click(screen.getAllByRole("button", { name: "Save to My Garage" })[1]!);
    expect(await screen.findByText("2024 Fixture Truck will be saved as soon as you're verified.")).toBeInTheDocument();
    expect(m.save).not.toHaveBeenCalled(); expect(m.list).not.toHaveBeenCalled();
    m.user = verified; view.rerender(<Page />);
    await waitFor(() => expect(m.save).toHaveBeenCalledTimes(1));
    expect(m.save).toHaveBeenCalledWith({ data: { token: OTHER } });
    view.rerender(<Page />);
    await waitFor(() => expect(m.list).toHaveBeenCalled());
    expect(m.save).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("dealeriq.garage.pending")).toBeNull();
  });

  it("saves a car chosen before an emailed-link sign-in reloaded the page", async () => {
    sessionStorage.setItem("dealeriq.garage.pending", JSON.stringify({ token: OTHER, title: "2024 Fixture Truck" })); m.user = verified;
    render(<Page />);
    await waitFor(() => expect(m.save).toHaveBeenCalledWith({ data: { token: OTHER } }));
    expect(m.save).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("2024 Fixture Truck is saved in My Garage.", { description: "Explore More is waiting below your saved cars in My Garage." }));
  });

  it("drops the chosen car when the guest closes the verification step", async () => {
    render(<Page />);
    fireEvent.click(screen.getAllByRole("button", { name: "Save to My Garage" })[0]!);
    fireEvent.click(await screen.findByRole("button", { name: "Close" }));
    expect(sessionStorage.getItem("dealeriq.garage.pending")).toBeNull(); expect(m.save).not.toHaveBeenCalled();
  });

  it("shows an already saved car as saved and does not save it again", async () => {
    m.user = verified;
    m.list.mockResolvedValue([{ id: "g1", token: TOKEN, savedAt: "2026-12-16T10:00:00Z", notes: "", dealer: "Fixture Store", title: "2025 Fixture Sedan", stock: "S1", state: "sold", price: null, photo: null }]);
    render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: "Saved in My Garage" }));
    expect(m.save).not.toHaveBeenCalled();
    expect(await screen.findByText("Sold")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "My Garage (1)", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Explore More" })).toBeInTheDocument();
  });

  it("keeps Explore More visible when a verified shopper's garage is empty", async () => {
    m.user = verified;
    render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: "My Garage" }));
    expect(await screen.findByText("No saved cars at Fixture Store yet. Tap Save to My Garage on any car to keep it here.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Explore More" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "TableSynq details" })).not.toBeInTheDocument();
  });
});
