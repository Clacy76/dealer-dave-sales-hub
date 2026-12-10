import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({ save: vi.fn(), scopes: [] as string[], role: "inventory_staff" }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/team/roster.functions", () => ({ importRoster: mocks.save }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const result = { error: null, data: table === "team_roster_entries" ? [
    { id: "saved-1", full_name: "Synthetic Employee", email: "staff@example.test", phone: null, role: mocks.role, status: "draft" },
  ] : [{ entity_id: "saved-1", details: { job_title: "Inventory Manager" } }] };
  const chain = { select: () => chain, eq: (key: string, value: string) => { if (key === "dealership_id") mocks.scopes.push(value); return chain; }, order: () => chain, limit: async () => result };
  return chain;
} } }));
import { RosterImport } from "./RosterImport";

const dealershipId = "9a8a1f4c-9214-4462-a0f4-74ce194f03f6";
async function load() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RosterImport dealershipId={dealershipId} /></QueryClientProvider>);
  const button = await screen.findByRole("button", { name: "Load saved roster (1)" });
  fireEvent.click(button);
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); mocks.scopes.length = 0; mocks.role = "inventory_staff"; });
describe("load saved employee roster", () => {
  it.each(["sales_manager", "finance_manager", "consultant", "inventory_staff"])("preserves allowed saved role %s without writing", async role => {
    mocks.role = role;
    await load();
    expect(screen.getByLabelText("App permission row 1")).toHaveValue(role);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it.each(["owner", "general_manager", "general_sales_manager"])("rejects protected saved role %s without loading or writing", async role => {
    mocks.role = role;
    await load();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByLabelText("App permission row 1")).not.toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("loads stored employee details and permissions from only the selected dealership without writing", async () => {
    await load();
    expect(screen.getByLabelText("full name row 1")).toHaveValue("Synthetic Employee");
    expect(screen.getByLabelText("job title row 1")).toHaveValue("Inventory Manager");
    expect(screen.getByLabelText("App permission row 1")).toHaveValue("inventory_staff");
    expect(screen.getByLabelText("Select employee 1")).toBeChecked();
    expect(new Set(mocks.scopes)).toEqual(new Set([dealershipId]));
    expect(mocks.scopes).toHaveLength(2);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("requires confirmation and explicit invitation selection before granting any invitation or email", async () => {
    mocks.save.mockResolvedValue([{ email: "staff@example.test", status: "Already on roster · no access changed" }]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await load();
    fireEvent.click(screen.getByRole("button", { name: "Confirm 1 employees" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({ data: { dealershipId, rows: [{ full_name: "Synthetic Employee", job_title: "Inventory Manager", email: "staff@example.test", phone: "", role: "inventory_staff" }], sourceFile: "Saved employee roster", createInvites: false, sendEmails: false } }));
  });
  it("clears invitation and email choices when the roster is loaded again", async () => {
    await load();
    fireEvent.click(screen.getByLabelText("Create dealership invitation links for selected employees"));
    fireEvent.click(screen.getByLabelText("Also send invitation emails"));
    fireEvent.click(screen.getByRole("button", { name: "Load saved roster (1)" }));
    expect(screen.getByLabelText("Create dealership invitation links for selected employees")).not.toBeChecked();
    expect(screen.getByLabelText("Also send invitation emails")).not.toBeChecked();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});