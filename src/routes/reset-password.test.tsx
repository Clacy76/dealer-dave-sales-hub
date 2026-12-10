import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
const m = vi.hoisted(() => ({ navigate: vi.fn(), update: vi.fn(), reset: vi.fn(), aal: vi.fn(), verify: vi.fn(), factors: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => () => ({ useSearch: () => ({ next: "/sales" }) }), useNavigate: () => m.navigate, Link: ({ children }: { children: unknown }) => children }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }), updateUser: m.update, resetPasswordForEmail: m.reset, mfa: { getAuthenticatorAssuranceLevel: m.aal, listFactors: m.factors, challengeAndVerify: m.verify } } } }));
import { ResetPassword } from "./reset-password";
beforeEach(() => { vi.clearAllMocks(); window.location.hash = "type=recovery"; m.aal.mockResolvedValue({ data: { currentLevel: "aal1", nextLevel: "aal1" } }); m.update.mockResolvedValue({ error: null }); m.reset.mockResolvedValue({ error: null }); });
afterEach(() => { cleanup(); window.location.hash = ""; });
const fill = () => { fireEvent.change(screen.getByLabelText("New password"), { target: { value: "disposable-password" } }); fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "disposable-password" } }); fireEvent.submit(screen.getByLabelText("New password").closest("form") as HTMLFormElement); };
describe("Sales password recovery", () => {
  it("returns to Sales after updating through a recovery session", async () => {
    render(<ResetPassword />); fill();
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/sales", replace: true }));
    expect(m.update).toHaveBeenCalledWith({ password: "disposable-password" });
  });
  it("retains administrator MFA before any password update", async () => {
    m.aal.mockResolvedValue({ data: { currentLevel: "aal1", nextLevel: "aal2" } });
    render(<ResetPassword />); fill();
    await waitFor(() => expect(screen.getByLabelText("Authenticator code")).toBeTruthy());
    expect(m.update).not.toHaveBeenCalled(); expect(m.navigate).not.toHaveBeenCalled();
  });
  it("allows recovery from an expired link only through an explicit new request", async () => {
    window.location.hash = "error_code=otp_expired&error=access_denied";
    render(<ResetPassword />);
    expect(m.reset).not.toHaveBeenCalled(); expect(m.update).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "rep@example.test" } });
    fireEvent.submit(screen.getByLabelText("Email").closest("form") as HTMLFormElement);
    await waitFor(() => expect(m.reset).toHaveBeenCalledWith("rep@example.test", { redirectTo: `${window.location.origin}/reset-password?next=%2Fsales` }));
  });
});