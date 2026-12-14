import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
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
  WorkspaceShell: ({ subtitle, nav, children, salesperson }: { subtitle: string; nav: { to: string; label: string }[]; children: ReactNode; salesperson?: { dealershipId: string; canManage: boolean } }) => <><p>{subtitle}</p><nav aria-label="Workspace">{nav.map(n => <a key={n.to} href={n.to}>{n.label}</a>)}</nav>{salesperson && <div aria-label="Account controls"><a href={`/c/${salesperson.dealershipId}/profile`}>My Card & Profile</a>{salesperson.canManage && <a href={`/d/${salesperson.dealershipId}/team`}>Management workspace</a>}</div>}{children}</>,
  Denied: ({ message }: { message: ReactNode }) => <div role="alert">{message}</div>,
}));
vi.mock("@/components/assistant/AssistantDock", () => ({ AssistantDock: ({ children }: { children: ReactNode }) => children }));
import { Route as Dealer } from "@/routes/_authenticated/d.$dealershipId";
import { Route as Consultant } from "@/routes/_authenticated/c.$dealershipId";
afterEach(() => { cleanup(); state.roles = ["owner"]; state.pathname = "/d/richardson/profile"; state.platformAdmin = false; });
const mount = (route: typeof Dealer | typeof Consultant) => { const Page = route.options.component!; return render(<Page />); };
const expectedSalespersonNav = [
  ["Leads", "/c/richardson/leads"],
  ["Conversations", "/c/richardson/conversations"],
  ["Internal Chat", "/c/richardson/internal-chat"],
  ["Calendar", "/c/richardson/calendar"],
  ["Trade-Ins", "/c/richardson/trade-ins"],
  ["Inventory", "/c/richardson/inventory"],
] as const;
function expectExactSalespersonNav() {
  const links = within(screen.getByRole("navigation", { name: "Workspace" })).getAllByRole("link");
  expect(links.map(link => [link.textContent, link.getAttribute("href")])).toEqual(expectedSalespersonNav);
}
describe("destination workspace navigation", () => {
  it.each(["owner", "sales_manager", "general_manager", "general_sales_manager", "finance_manager"])("retains full management navigation and destination paths for %s", role => {
    state.roles = [role]; mount(Dealer);
    expect(screen.getByText("Management workspace")).toBeInTheDocument();
    for (const [label, path] of [["Sales Team", "team"], ["Deal Desk", "deals"], ["Leads", "leads"], ["Inventory", "inventory"], ["Reports", "m/reports"]] as const) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", `/d/richardson/${path}`);
    }
    expect(screen.getByRole("link", { name: "My Card & Profile" })).toHaveAttribute("href", "/d/richardson/profile");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it.each(["sales_manager", "general_manager", "general_sales_manager"])("does not downgrade %s on a shared customer page", role => {
    state.roles = [role]; state.pathname = "/d/richardson/leads"; mount(Dealer);
    expect(screen.getByText("Management workspace")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sales Team" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "AI Team" })).toBeInTheDocument();
  });
  it("keeps exactly six salesperson tools and an authorized management return for a dual-role manager", () => {
    state.roles = ["consultant", "sales_manager"]; state.pathname = "/c/richardson/profile"; mount(Consultant);
    expect(screen.getByText("Salesperson workspace")).toBeInTheDocument();
    expectExactSalespersonNav();
    expect(screen.getByRole("link", { name: "My Card & Profile" })).toHaveAttribute("href", "/c/richardson/profile");
    expect(screen.getByRole("link", { name: "Management workspace" })).toHaveAttribute("href", "/d/richardson/team");
    expect(screen.queryByRole("link", { name: "Sales CRM" })).not.toBeInTheDocument();
  });
  it("keeps the same six tools for a salesperson without granting Team or corporate CRM access", () => {
    state.roles = ["consultant"]; mount(Consultant);
    expectExactSalespersonNav();
    expect(screen.queryByRole("link", { name: "Management workspace" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sales CRM" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("no management access at this dealership");
    cleanup(); state.pathname = "/d/richardson/team"; mount(Dealer);
    expect(screen.getByRole("alert")).toHaveTextContent("Management access is not authorized for Richardson");
    expect(screen.queryByText("Destination page")).not.toBeInTheDocument();
  });
  it("keeps the exact six-tool salesperson sidebar on legacy shared dealership links", () => {
    state.roles = ["consultant"]; state.pathname = "/d/richardson/leads"; mount(Dealer);
    expect(screen.getByText("Salesperson workspace")).toBeInTheDocument();
    expectExactSalespersonNav();
    expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "AI Team" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Management workspace" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Card & Profile" })).toHaveAttribute("href", "/c/richardson/profile");
  });
});
