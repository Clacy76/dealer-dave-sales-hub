import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
const state = vi.hoisted(() => ({ roles: ["owner"], pathname: "/d/richardson/profile", id: "richardson", platformAdmin: false }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: () => ReactNode }) => ({ options, useParams: () => ({ dealershipId: state.id }) }),
  useLocation: () => ({ pathname: state.pathname }),
  Outlet: () => <p>Destination page</p>,
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/lib/use-workspace", () => ({ useWorkspace: () => ({ roles: state.roles, dealership: { name: "Richardson" }, loading: false, platformAdmin: state.platformAdmin, platformReason: null }) }));
vi.mock("@/components/WorkspaceShell", () => ({
  WorkspaceShell: ({ subtitle, nav, children }: { subtitle: string; nav: { to: string; label: string }[]; children: ReactNode }) => <><p>{subtitle}</p><nav>{nav.map(n => <a key={n.to} href={n.to}>{n.label}</a>)}</nav>{children}</>,
  Denied: ({ message }: { message: ReactNode }) => <div role="alert">{message}</div>,
}));
vi.mock("@/components/assistant/AssistantDock", () => ({ AssistantDock: ({ children }: { children: ReactNode }) => children }));
import { Route as Dealer } from "@/routes/_authenticated/d.$dealershipId";
import { Route as Consultant } from "@/routes/_authenticated/c.$dealershipId";
afterEach(() => { cleanup(); state.roles = ["owner"]; state.pathname = "/d/richardson/profile"; state.platformAdmin = false; });
const mount = (route: typeof Dealer | typeof Consultant) => { const Page = route.options.component!; return render(<Page />); };
describe("destination workspace navigation", () => {
  it.each(["owner", "sales_manager", "finance_manager"])("retains management and the destination Team/card paths for %s", role => {
    state.roles = [role]; mount(Dealer);
    expect(screen.getByText("Management workspace")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sales Team" })).toHaveAttribute("href", "/d/richardson/team");
    expect(screen.getByRole("link", { name: "My Card & Profile" })).toHaveAttribute("href", "/d/richardson/profile");
  });
  it("keeps a deliberate salesperson view for a dual-role manager, with an authorized way back to Team", () => {
    state.roles = ["consultant", "sales_manager"]; state.pathname = "/c/richardson/profile"; mount(Consultant);
    expect(screen.getByText("Salesperson workspace")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Card & Profile" })).toHaveAttribute("href", "/c/richardson/profile");
    expect(screen.getByRole("link", { name: "Sales Team" })).toHaveAttribute("href", "/d/richardson/team");
  });
  it("does not give a salesperson Team management and explains missing authority", () => {
    state.roles = ["consultant"]; mount(Consultant);
    expect(screen.queryByRole("link", { name: "Sales Team" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("no management access at this dealership");
    cleanup(); state.pathname = "/d/richardson/team"; mount(Dealer);
    expect(screen.getByRole("alert")).toHaveTextContent("Management access is not authorized for Richardson");
    expect(screen.queryByText("Destination page")).not.toBeInTheDocument();
  });
});
