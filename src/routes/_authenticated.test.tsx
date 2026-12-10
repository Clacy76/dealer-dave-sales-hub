import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ path: "/sales", navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => () => ({}), Outlet: () => null, redirect: vi.fn(), useNavigate: () => mocks.navigate, useLocation: () => ({ pathname: mocks.path }) }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
import { AuthGate } from "./_authenticated";
afterEach(() => { cleanup(); mocks.navigate.mockClear(); });
describe("sign-out destination isolation", () => {
  it("keeps Sales Team Login when the signed-out gate runs alongside shell sign-out", async () => {
    mocks.path = "/sales/calendar"; render(<AuthGate />);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/auth", search: { next: "/sales" }, replace: true }));
  });
  it("leaves existing dealer sign-out unchanged", async () => {
    mocks.path = "/d/test-dealer"; render(<AuthGate />);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/auth", search: {}, replace: true }));
  });
  it("does not erase the login destination while the old layout unmounts", () => {
    mocks.path = "/auth"; render(<AuthGate />);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});