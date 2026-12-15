import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mock = vi.hoisted(() => ({ fail: false }));
vi.mock("@/components/tower/RecordSale", () => ({ RecordSale: () => <button>Record sale</button> }));
vi.mock("@/lib/tower/salesperson-profile", () => ({ salespersonProfileQuery: () => ({ queryKey: ["test-profile"], queryFn: async () => {
  if (mock.fail) throw new Error("denied");
  return { profile: { full_name: "Test Salesperson", email: "test@example.test" }, active: 1200, newLeads: 8, sold: 3, open: 25, overdue: 2, completed: 9, goal: 10,
    leads: [{ id: "customer1", first_name: "Pat", last_name: "Buyer", status: "new" }],
    followups: [{ id: "task1", customer_id: "customer1", title: "Call buyer", due_at: "2026-12-14T12:00:00Z", customers: { first_name: "Pat", last_name: "Buyer" } }, { id: "task2", customer_id: null, title: "Prepare notes", due_at: "2026-12-14T12:00:00Z", customers: null }] };
} }) }));
import { SalespersonProfile } from "@/components/tower/SalespersonProfile";
afterEach(() => { cleanup(); mock.fail = false; });
function mount() {
  const onClose = vi.fn(), onOpenCustomer = vi.fn();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SalespersonProfile dealershipId="dealer" userId="rep" name="Rep" year={2026} month={11} onClose={onClose} onOpenCustomer={onOpenCustomer} /></QueryClientProvider>);
  return { onClose, onOpenCustomer };
}
describe("whiteboard salesperson detail", () => {
  it("opens linked leads and follow-up customers without editing or changing identity", async () => {
    const { onOpenCustomer, onClose } = mount();
    await screen.findByText("Showing 1 of 1200, newest first.");
    fireEvent.click(screen.getByRole("button", { name: /^Pat Buyer$/ }));
    expect(onOpenCustomer).toHaveBeenCalledWith("customer1");
    fireEvent.click(screen.getByRole("button", { name: /^Pat Buyer — Call buyer$/ }));
    expect(onOpenCustomer).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Prepare notes" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /^Close$/ }));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("reports full counts independently of the bounded lists and selected month", async () => {
    mount(); await screen.findByText("Showing 1 of 1200, newest first.");
    expect(screen.getByText("Showing 2 of 25, earliest due first.")).toBeInTheDocument();
    expect(screen.getByText(/December 2026/)).toBeInTheDocument();
    expect(screen.getByText("Monthly goal: 10 · 3 of 10 units")).toBeInTheDocument();
  });
  it("shows failed reads without fabricated zero stats", async () => {
    mock.fail = true; mount();
    await screen.findByRole("alert");
    expect(screen.queryByText("Active leads", { exact: true })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
