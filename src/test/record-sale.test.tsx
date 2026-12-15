import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({ roles: ["owner"], status: "", fail: false, save: vi.fn() }));
vi.mock("@/lib/use-workspace", () => ({ useWorkspace: () => ({ roles: state.roles }) }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a href="#worksheet">{children}</a> }));
vi.mock("@/lib/tower/record-sale", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/tower/record-sale")>(), recordBoardSale: state.save }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "neq", "order", "limit"]) chain[method] = () => chain;
  chain["then"] = (resolve: (v: unknown) => void) => resolve({ data: state.status ? [{ id: "deal", status: state.status }] : [], error: state.fail ? new Error("denied") : null }); return chain;
} } }));
import { RecordSale } from "@/components/tower/RecordSale";
const mount = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  render(<QueryClientProvider client={qc}><RecordSale dealershipId="dealer" userId="rep" customerId="customer" name="Pat Buyer" /></QueryClientProvider>);
  return invalidate;
};
afterEach(() => { cleanup(); state.roles = ["owner"]; state.status = ""; state.fail = false; state.save.mockReset(); });
describe("sales profile sale controls", () => {
  it.each(["owner", "sales_manager", "general_manager", "general_sales_manager"])("%s can confirm a sale and refresh board and profile", async role => {
    state.roles = [role]; const invalidate = mount();
    fireEvent.click(screen.getByRole("button", { name: "Record sale for Pat Buyer" }));
    const confirm = await screen.findByRole("button", { name: "Confirm sold" });
    await waitFor(() => expect(confirm).toBeEnabled()); expect(state.save).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    await waitFor(() => expect(state.save).toHaveBeenCalledWith("dealer", "rep", "customer"));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["sales-tower", "dealer"] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["tower-salesperson-profile", "dealer"] });
    await screen.findByRole("button", { name: "Record sale for Pat Buyer" });
  });
  it("does not show the manager action to consultants", () => { state.roles = ["consultant"]; mount(); expect(screen.queryByRole("button")).not.toBeInTheDocument(); });
  it("cancellation writes nothing", async () => { mount(); fireEvent.click(screen.getByRole("button", { name: "Record sale for Pat Buyer" })); fireEvent.click(await screen.findByRole("button", { name: "Cancel" })); expect(state.save).not.toHaveBeenCalled(); });
  it("shows the approval path rather than allowing a working deal to close", async () => { state.status = "working"; mount(); fireEvent.click(screen.getByRole("button", { name: "Record sale for Pat Buyer" })); await screen.findByText("Complete manager approval in the worksheet before marking sold."); expect(screen.getByRole("button", { name: "Confirm sold" })).toBeDisabled(); expect(screen.getByRole("link", { name: "Open deal worksheet" })).toBeInTheDocument(); });
  it("keeps a failed save open and never reports success", async () => { state.save.mockRejectedValue(new Error("board not saved")); mount(); fireEvent.click(screen.getByRole("button", { name: "Record sale for Pat Buyer" })); const button = await screen.findByRole("button", { name: "Confirm sold" }); await waitFor(() => expect(button).toBeEnabled()); fireEvent.click(button); expect(await screen.findByRole("alert")).toHaveTextContent("board not saved"); });
});
