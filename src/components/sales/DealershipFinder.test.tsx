import { fireEvent, render as rtlRender, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { DealershipFinder } from "./DealershipFinder";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DirectoryResult } from "@/lib/sales/directory";

const mocks = vi.hoisted(() => ({ search: vi.fn(), open: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@/lib/sales/directory.functions", () => ({ searchSalesDealerships: mocks.search, openSalesDirectoryLead: mocks.open }));

function render(element: React.ReactNode, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return rtlRender(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

const result: DirectoryResult = {
  placeId: "real-place-id",
  name: "Autos of Plano",
  address: "1601 Capital Ave, Plano, TX 75074",
  city: "Plano",
  state: "TX",
  phone: "(972) 422-2244",
  website: "https://www.autosofplano.com/",
  mapsUrl: "https://maps.google.com/?cid=1",
};

describe("DealershipFinder", () => {
  beforeEach(() => { mocks.search.mockReset(); mocks.open.mockReset(); mocks.navigate.mockReset(); });

  it("searches Plano, shows attributed real fields, and opens a caller-owned lead once on repeat clicks", async () => {
    let resolveOpen: ((value: { ok: true; prospectId: string; alreadyExists: boolean }) => void) | undefined;
    mocks.search.mockResolvedValue({ ok: true, results: [result], attribution: "Business data: Google Maps" });
    mocks.open.mockReturnValue(new Promise((resolve) => { resolveOpen = resolve; }));
    render(<DealershipFinder userId="rep-1" role="rep" />);
    fireEvent.change(screen.getByLabelText("Name or keyword"), { target: { value: "Autos" } });
    fireEvent.change(screen.getByLabelText(/City\/state or ZIP/), { target: { value: "Plano, TX" } });
    fireEvent.change(screen.getByLabelText("Dealership search"), { target: { value: "independent" } });
    fireEvent.click(screen.getByRole("button", { name: "Find Dealerships" }));
    expect(await screen.findByText("Autos of Plano")).toBeInTheDocument();
    expect(mocks.search).toHaveBeenCalledWith({ data: { keyword: "Autos", location: "Plano, TX", kind: "independent", companyType: "dealership" } });
    expect(screen.getByRole("link", { name: "Call Autos of Plano" })).toHaveAttribute("href", "tel:9724222244");
    expect(screen.getByText("Source: Google Maps")).toBeInTheDocument();
    const add = screen.getByRole("button", { name: "Add & Open Lead" });
    fireEvent.click(add); fireEvent.click(add);
    expect(mocks.open).toHaveBeenCalledTimes(1);
    resolveOpen?.({ ok: true, prospectId: "11111111-1111-1111-1111-111111111111", alreadyExists: false });
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/sales/prospects/$prospectId", params: { prospectId: "11111111-1111-1111-1111-111111111111" } }));
  });

  it("labels an existing visible match Open Lead", async () => {
    mocks.search.mockResolvedValue({ ok: true, results: [{ ...result, existingProspectId: "lead-1" }] });
    render(<DealershipFinder userId="rep-1" role="rep" />);
    fireEvent.change(screen.getByLabelText(/City\/state or ZIP/), { target: { value: "75074" } });
    fireEvent.click(screen.getByRole("button", { name: "Find Dealerships" }));
    expect(await screen.findByText("Already in your leads")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open Lead" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add & Open Lead" })).not.toBeInTheDocument();
  });

  it("shows empty and unauthorized/error states without fabricating results", async () => {
    mocks.search.mockResolvedValueOnce({ ok: true, results: [] });
    const { unmount } = render(<DealershipFinder userId="rep-1" role="rep" />);
    fireEvent.change(screen.getByLabelText(/City\/state or ZIP/), { target: { value: "Plano, TX" } });
    fireEvent.click(screen.getByRole("button", { name: "Find Dealerships" }));
    expect(await screen.findByText("No dealerships found")).toBeInTheDocument();
    unmount();
    mocks.search.mockResolvedValueOnce({ ok: false, error: "DealerIQ Sales access is required." });
    render(<DealershipFinder userId="rep-1" role="rep" />);
    fireEvent.change(screen.getByLabelText(/City\/state or ZIP/), { target: { value: "Plano, TX" } });
    fireEvent.click(screen.getByRole("button", { name: "Find Dealerships" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("DealerIQ Sales access is required.");
    expect(screen.queryByText("Autos of Plano")).not.toBeInTheDocument();
  });

  it("retains the pulled list and search fields on return without another lookup", async () => {
    const client = new QueryClient();
    mocks.search.mockResolvedValue({ ok: true, results: [result] });
    mocks.open.mockResolvedValue({ ok: true, prospectId: "lead-1", alreadyExists: false });
    const first = render(<DealershipFinder userId="rep-1" role="rep" />, client);
    fireEvent.change(screen.getByLabelText("Name or keyword"), { target: { value: "Autos" } });
    fireEvent.change(screen.getByLabelText(/City\/state or ZIP/), { target: { value: "Plano, TX" } });
    fireEvent.click(screen.getByRole("button", { name: "Find Dealerships" }));
    await screen.findByText("Autos of Plano");
    fireEvent.click(screen.getByRole("button", { name: "Add & Open Lead" }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledTimes(1));
    first.unmount();
    render(<DealershipFinder userId="rep-1" role="rep" />, client);
    expect(await screen.findByText("Autos of Plano")).toBeInTheDocument();
    expect(screen.getByLabelText("Name or keyword")).toHaveValue("Autos");
    expect(screen.getByLabelText(/City\/state or ZIP/)).toHaveValue("Plano, TX");
    expect(screen.getByRole("button", { name: "Open Lead" })).toBeInTheDocument();
    expect(mocks.search).toHaveBeenCalledTimes(1);
  });

  it("requires a location before spending a directory lookup", () => {
    render(<DealershipFinder userId="rep-1" role="rep" />);
    fireEvent.click(screen.getByRole("button", { name: "Find Dealerships" }));
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it("searches a vendor type from the same form and saves that type on the same lead", async () => {
    const lender: DirectoryResult = { ...result, placeId: "lender-place", name: "Example Dealer Floorplan Co", companyType: "finance" };
    mocks.search.mockResolvedValue({ ok: true, results: [lender] });
    mocks.open.mockResolvedValue({ ok: true, prospectId: "lead-9", alreadyExists: false });
    render(<DealershipFinder userId="rep-1" role="rep" />);
    expect(screen.getByLabelText("Search for")).toHaveValue("dealership");
    expect(mocks.search).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Search for"), { target: { value: "finance" } });
    expect(mocks.search).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Dealership search")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Name or keyword"), { target: { value: "floorplan" } });
    fireEvent.change(screen.getByLabelText(/City\/state or ZIP/), { target: { value: "75024" } });
    fireEvent.click(screen.getByRole("button", { name: "Find Companies" }));
    expect(await screen.findByText("Example Dealer Floorplan Co")).toBeInTheDocument();
    expect(mocks.search).toHaveBeenCalledTimes(1);
    expect(mocks.search).toHaveBeenCalledWith({ data: { keyword: "floorplan", location: "75024", kind: "all", companyType: "finance" } });
    expect(screen.getByText(/not checked for fit/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add & Open Lead" }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/sales/prospects/$prospectId", params: { prospectId: "lead-9" } }));
    expect(mocks.open).toHaveBeenCalledWith({ data: expect.objectContaining({ placeId: "lender-place", companyType: "finance" }) });
  });

  it("keeps the type each result was searched with when the selector changes afterwards", async () => {
    mocks.search.mockResolvedValue({ ok: true, results: [{ ...result, companyType: "crm_dms" }] });
    mocks.open.mockResolvedValue({ ok: true, prospectId: "lead-3", alreadyExists: false });
    render(<DealershipFinder userId="rep-1" role="rep" />);
    fireEvent.change(screen.getByLabelText("Search for"), { target: { value: "crm_dms" } });
    fireEvent.change(screen.getByLabelText(/City\/state or ZIP/), { target: { value: "Plano, TX" } });
    fireEvent.click(screen.getByRole("button", { name: "Find Companies" }));
    await screen.findByText("Autos of Plano");
    fireEvent.change(screen.getByLabelText("Search for"), { target: { value: "dealership" } });
    fireEvent.click(screen.getByRole("button", { name: "Add & Open Lead" }));
    await waitFor(() => expect(mocks.open).toHaveBeenCalledWith({ data: expect.objectContaining({ companyType: "crm_dms" }) }));
    expect(mocks.search).toHaveBeenCalledTimes(1);
  });

  it("shows a vendor provider error and no stand-in list", async () => {
    mocks.search.mockResolvedValue({ ok: false, error: "Google Maps business search is temporarily rate-limited. Wait a moment and try again." });
    render(<DealershipFinder userId="rep-1" role="rep" />);
    fireEvent.change(screen.getByLabelText("Search for"), { target: { value: "warranty_fi" } });
    fireEvent.change(screen.getByLabelText(/City\/state or ZIP/), { target: { value: "Plano, TX" } });
    fireEvent.click(screen.getByRole("button", { name: "Find Companies" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("rate-limited");
    expect(screen.queryByRole("button", { name: /Open Lead/ })).not.toBeInTheDocument();
  });
});
