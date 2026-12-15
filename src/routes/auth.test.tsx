import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  search: {} as { next?: string; email?: string; mode?: "signup" | "signin" },
  user: null as { id: string } | null,
  ready: false, navigate: vi.fn(), rpc: vi.fn(), invalidate: vi.fn(),
  signIn: vi.fn(), signUp: vi.fn(), reset: vi.fn(), resend: vi.fn(), otp: vi.fn(), error: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => () => ({ useSearch: () => mocks.search }), useNavigate: () => mocks.navigate }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: mocks.invalidate }) }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/lib/use-dashboard-path", () => ({ useDashboardPath: () => ({ path: "/d/dealer", ready: mocks.ready }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc, auth: { signInWithPassword: mocks.signIn, signUp: mocks.signUp, resetPasswordForEmail: mocks.reset, resend: mocks.resend, signInWithOtp: mocks.otp } } }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => mocks.reset }));
vi.mock("@/lib/auth/password-reset.functions", () => ({ requestPasswordReset: {} }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: vi.fn() } }));
vi.mock("@/components/pwa/InstallAppButton", () => ({ InstallAppButton: () => null }));
import { AuthPage } from "./auth";

beforeEach(() => {
  vi.clearAllMocks(); mocks.user = null; mocks.ready = false; mocks.search = { next: "/sales" };
  sessionStorage.clear();
  for (const fn of [mocks.rpc, mocks.reset, mocks.resend, mocks.signIn, mocks.signUp, mocks.otp]) fn.mockResolvedValue({ error: null });
});
afterEach(cleanup);
describe("Sales password sign-in without dealership onboarding", () => {
  it("routes a signed-in Sales user directly without waiting for dealership queries or claiming dealership access", async () => {
    mocks.user = { id: "disposable-rep" };
    render(<AuthPage />);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/sales", replace: true }));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("submits email and password and leaves a wrong-password user on login", async () => {
    mocks.signIn.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    render(<AuthPage />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "rep@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-test-password" } });
    fireEvent.submit(screen.getByLabelText("Email").closest("form") as HTMLFormElement);
    await waitFor(() => expect(mocks.signIn).toHaveBeenCalledWith({ email: "rep@example.test", password: "wrong-test-password" }));
    expect(mocks.error).toHaveBeenCalledWith("Invalid login credentials");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("retains the Sales target when explicitly requesting a reset", async () => {
    render(<AuthPage />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "rep@example.test" } });
    expect(mocks.reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    await waitFor(() => expect(mocks.reset).toHaveBeenCalledWith({ data: { email: "rep@example.test", origin: window.location.origin, next: "/sales" } }));
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
  });
  it("creates only a login, keeps confirmation on a public entry, and never grants CRM access", async () => {
    mocks.search = { next: "/sales", mode: "signup", email: "rep@example.test" };
    render(<AuthPage />);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Disposable Rep" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password-only" } });
    fireEvent.submit(screen.getByLabelText("Email").closest("form") as HTMLFormElement);
    await waitFor(() => expect(mocks.signUp).toHaveBeenCalledWith({ email: "rep@example.test", password: "test-password-only", options: { emailRedirectTo: `${window.location.origin}/auth?next=%2Fsales`, data: { full_name: "Disposable Rep" } } }));
    expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("resends expired account confirmation only after an explicit action", async () => {
    mocks.search = { next: "/sales", email: "rep@example.test" };
    render(<AuthPage />);
    expect(mocks.resend).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Resend account confirmation" }));
    await waitFor(() => expect(mocks.resend).toHaveBeenCalledWith({ type: "signup", email: "rep@example.test", options: { emailRedirectTo: `${window.location.origin}/auth?next=%2Fsales` } }));
  });
  it("preserves normal dealer sign-in and direct dealership onboarding", async () => {
    mocks.search = {}; mocks.user = { id: "disposable-dealer" }; mocks.ready = true;
    render(<AuthPage />);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/d/dealer", replace: true }));
    expect(mocks.rpc).toHaveBeenCalledWith("claim_direct_onboarding");
  });
  it("preserves the explicit administrator invitation destination", async () => {
    mocks.search = { next: "/admin-invite/test-only" }; mocks.user = { id: "disposable-admin" };
    render(<AuthPage />);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/admin-invite/test-only", replace: true }));
  });
  it("recovers from account creation without automatically sending again and retains the submitted email", async () => {
    mocks.search = { next: "/invite/test-only", mode: "signup" };
    render(<AuthPage />);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Disposable Employee" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "employee@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password-only" } });
    fireEvent.submit(screen.getByLabelText("Email").closest("form") as HTMLFormElement);
    await screen.findByRole("button", { name: "Back to sign in" });
    expect(mocks.resend).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Resend account confirmation" }));
    await waitFor(() => expect(mocks.resend).toHaveBeenCalledWith({ type: "signup", email: "employee@example.test", options: { emailRedirectTo: `${window.location.origin}/auth?next=%2Finvite%2Ftest-only` } }));
    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("employee@example.test");
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("retains the team invitation destination for email-code login without creating another account", async () => {
    mocks.search = { next: "/invite/test-only", email: "employee@example.test", mode: "signin" };
    render(<AuthPage />);
    fireEvent.click(screen.getByRole("button", { name: "Use an email code" }));
    fireEvent.click(screen.getByRole("button", { name: "Email me a new code" }));
    await waitFor(() => expect(mocks.otp).toHaveBeenCalledWith({ email: "employee@example.test", options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth?next=%2Finvite%2Ftest-only` } }));
    expect(mocks.signUp).not.toHaveBeenCalled();
  });
});