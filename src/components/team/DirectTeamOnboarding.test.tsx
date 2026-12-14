import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({ inPerson: vi.fn(), email: vi.fn(), rpc: vi.fn(), warning: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("@/lib/team/direct-onboarding.functions", () => ({ createTeamAccountInPerson: m.inPerson, directOnboardTeamMember: m.email }));
vi.mock("@/lib/team/recovery-email.functions", () => ({ setTeamRecoveryEmail: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: m.rpc } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: m.warning } }));
import { DirectTeamOnboarding } from "./DirectTeamOnboarding";
const dealer = "00000000-0000-4000-8000-000000000001";
function open() {
  const onComplete = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><DirectTeamOnboarding dealershipId={dealer} roles={["owner"]} onComplete={onComplete} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Example Rep" } });
  fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "rep@example.test" } });
  fireEvent.click(screen.getByRole("checkbox"));
  return onComplete;
}
beforeEach(() => { vi.clearAllMocks(); m.inPerson.mockResolvedValue({ status: "created" }); m.email.mockResolvedValue({ status: "code_sent" }); m.rpc.mockResolvedValue({ error: null }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("automatic onboarding card preparation", () => {
  it.each(["created", "attached"])("prepares dealership cards after %s access, without a second form", async status => {
    m.inPerson.mockResolvedValue({ status });
    const done = open();
    fireEvent.change(screen.getByLabelText("Password (at least 10 characters)"), { target: { value: "Synthetic12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account & launch" }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(m.rpc).toHaveBeenCalledWith("prepare_dealership_profile_cards", { _dealer: dealer });
    expect(screen.getByRole("status")).toHaveTextContent("digital card and QR code are ready");
    expect(screen.getByRole("status")).toHaveTextContent("Open My Card & Profile");
  });
  it("does not create cards for a pending unverified invitation", async () => {
    const done = open(); vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("radio", { name: "Email them a code" }));
    fireEvent.click(screen.getByRole("button", { name: "Prepare & email code" }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(m.rpc).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("when verified dealership access starts");
  });
  it("reports card preparation failure without pretending access creation failed", async () => {
    m.rpc.mockResolvedValue({ error: { message: "Unavailable" } }); const done = open();
    fireEvent.change(screen.getByLabelText("Password (at least 10 characters)"), { target: { value: "Synthetic12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account & launch" }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status")).toHaveTextContent("Card preparation needs a retry");
    expect(screen.getByRole("status")).not.toHaveTextContent("digital card and QR code are ready");
    expect(m.warning).toHaveBeenCalled();
  });
});