import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProspectList } from "./ProspectList";
import type { SalesCtx } from "./SalesShell";
import type { SalesListSearch } from "@/lib/sales/list-session";

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), from: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  Link: ({ children, to, params, search }: { children: React.ReactNode; to: string; params?: { prospectId?: string }; search?: { log?: string } }) => <a href={`${to}${params?.prospectId ? `/${params.prospectId}` : ""}${search?.log ? `?log=${search.log}` : ""}`}>{children}</a>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/sales/directory.functions", () => ({ searchSalesDealerships: vi.fn(), openSalesDirectoryLead: vi.fn() }));
vi.mock("@/components/sales/DealershipFinder", () => ({ DealershipFinder: () => <div>Finder fixture</div> }));
vi.mock("@/components/sales/PartnerFinder", () => ({ PartnerFinder: () => <div>Partner finder fixture</div> }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));

const prospect = {
  id: "lead-1", store_name: "Autos of Plano", group_name: null, address_line: "1601 Capital Ave, Plano, TX 75074",
  city: "Plano", state: "TX", contact_name: null, contact_title: null, phone: "(972) 422-2244", email: null,
  assigned_rep: "rep-1", stage: "new", next_follow_up_at: null, created_by: "rep-1", created_at: "2026-11-25T00:00:00Z", updated_at: "2026-11-25T00:00:00Z",
  website: "https://www.autosofplano.com/", source_provider: "google_maps", source_reference: "place-1", dealership_kind: "unknown",
};
const rep: SalesCtx = { userId: "rep-1", role: "rep", staff: [{ user_id: "rep-1", email: "rep@example.com", role: "rep", active: true }] };
const manager: SalesCtx = { ...rep, role: "manager" };

function setup(ctx: SalesCtx, listSearch: SalesListSearch = {}) {
  mocks.from.mockImplementation((table: string) => table === "diq_sales_prospects"
    ? { select: () => ({ order: () => ({ limit: async () => ({ data: [prospect], error: null }) }) }) }
    : { select: () => ({ eq: () => ({ gte: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) }) }) });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><ProspectList ctx={ctx} listSearch={listSearch} /></QueryClientProvider>);
}

describe("ProspectList", () => {
  beforeEach(() => { mocks.navigate.mockReset(); mocks.from.mockReset(); });

  it("labels manager saved leads Team Leads and provides row, Call and Log Call shortcuts", async () => {
    setup(manager);
    expect(await screen.findByRole("heading", { name: "Team Leads" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Autos of Plano" })).toBeInTheDocument();
    const row = screen.getByRole("row", { name: /Autos of Plano/ });
    fireEvent.keyDown(row, { key: "Enter" });
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/sales/prospects/$prospectId", params: { prospectId: "lead-1" } });
    expect(screen.getByRole("link", { name: "Call Autos of Plano" })).toHaveAttribute("href", "tel:9724222244");
    expect(screen.getByRole("link", { name: "Log Call" })).toHaveAttribute("href", expect.stringContaining("?log=call"));
    expect(screen.getByRole("button", { name: "Add Dealership" })).toBeInTheDocument();
  });

  it("labels rep saved leads My Leads and opens the prominent finder tab", async () => {
    setup(rep);
    expect(await screen.findByRole("heading", { name: "My Leads" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Find Dealerships" }));
    expect(screen.getByText("Finder fixture")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Find Dealerships" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add manually" })).toBeInTheDocument();
  });

  it("hides the partner tab but keeps direct partner links working", () => {
    setup(rep, { view: "partners" });
    expect(screen.queryByRole("tab", { name: "Find Partners" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Find Partners" })).toBeInTheDocument();
    expect(screen.getByText("Partner finder fixture")).toBeInTheDocument();
  });
});
