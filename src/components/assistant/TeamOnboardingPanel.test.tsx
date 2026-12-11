import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({ insert: vi.fn(), send: vi.fn(), message: vi.fn(), source: null as string | null }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("sonner", () => ({ toast: { message: mocks.message, error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/team/invite-email.functions", () => ({ emailInvitation: mocks.send }));
vi.mock("@/components/team/DirectTeamOnboarding", () => ({ DirectTeamOnboarding: () => <div>Authorized in-person setup</div> }));
vi.mock("@/lib/queries", () => ({ teamQuery: () => ({ queryKey: ["team"], queryFn: async () => [] }), invitationsQuery: () => ({ queryKey: ["invitations"], queryFn: async () => [{ id: "pending-1", email: "invited@example.test", role: "consultant", token: "synthetic-token", expires_at: "2099-01-01", accepted_at: null, source: mocks.source }] }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: async () => ({ data: { user: { id: "manager" } } }) }, from: () => ({ insert: mocks.insert }) } }));
import { TeamOnboardingPanel } from "./TeamOnboardingPanel";
afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.source = null; });
describe("previously invited team member", () => {
  it.each([null, "direct_email_code"])("reuses pending %s setup without another write or email", async source => {
    mocks.source = source;
    render(<QueryClientProvider client={new QueryClient()}><TeamOnboardingPanel dealershipId="dealer" roles={["owner"]} /></QueryClientProvider>);
    await screen.findByText(/invited@example.test ·/);
    fireEvent.change(screen.getByLabelText("Teammate email"), { target: { value: "INVITED@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Create invite" }));
    await waitFor(() => expect(mocks.message).toHaveBeenCalled());
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
    expect(screen.getByText("Authorized in-person setup")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/in-person setup/i);
    if (source === "direct_email_code") expect(screen.getByRole("status")).not.toHaveTextContent("synthetic-token");
  });
});
