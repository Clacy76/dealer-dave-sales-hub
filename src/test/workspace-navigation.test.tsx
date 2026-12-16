import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
const state = vi.hoisted(() => ({ roles: ["owner"] as string[], pathname: "/d/richardson/profile", id: "richardson", platformAdmin: false, loading: false, navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: () => ReactNode }) => ({ options, useParams: () => ({ dealershipId: state.id }) }),
  useLocation: () => ({ pathname: state.pathname, searchStr: "" }),
  useNavigate: () => state.navigate,
  Outlet: () => <p>Destination page</p>,
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  Navigate: ({ to, params }: { to: string; params: Record<string, string> }) => <p data-testid="redirect">{Object.entries(params).reduce((path, [k, v]) => path.replace(`$${k}`, v), to)}</p>,
}));
vi.mock("@/lib/use-workspace", () => ({ useWorkspace: () => ({ user: { id: "u1" }, roles: state.loading ? [] : state.roles, dealership: { name: "Richardson" }, loading: state.loading, ready: !state.loading, platformAdmin: state.platformAdmin, platformReason: null }) }));
vi.mock("@/components/WorkspaceShell", () => ({
  WorkspaceShell: ({ subtitle, nav, children, salesperson, view }: { subtitle: string; nav: { to: string; label: string }[]; children: ReactNode; salesperson?: { dealershipId: string; canManage: boolean }; view?: { current: string; allowed: string[]; onSelect: (v: string) => void } }) => <><p>{subtitle}</p>{view && <p data-testid="view">{view.current}|{view.allowed.join(",")}</p>}{view?.allowed.map(v => <button key={v} onClick={() => view.onSelect(v)}>Switch to {v}</button>)}<nav aria-label="Workspace">{nav.map(n => <a key={n.to} href={n.to}>{n.label}</a>)}</nav>{salesperson && <div aria-label="Account controls"><a href={`/c/${salesperson.dealershipId}/profile`}>My Card & Profile</a>{salesperson.canManage && <a href={`/d/${salesperson.dealershipId}/team`}>Management workspace</a>}</div>}{children}</>,
  Denied: ({ message }: { message: ReactNode }) => <div role="alert">{message}</div>,
}));
vi.mock("@/components/assistant/AssistantDock", () => ({ AssistantDock: ({ children }: { children: ReactNode }) => children }));
import { Route as Dealer } from "@/routes/_authenticated/d.$dealershipId";
import { Route as Consultant } from "@/routes/_authenticated/c.$dealershipId";
const choose = (view: string, user = "u1", dealer = "richardson") => sessionStorage.setItem(`diq-viewpoint:${user}:${dealer}`, view);
const chosen = () => sessionStorage.getItem("diq-viewpoint:u1:richardson");
afterEach(() => { cleanup(); sessionStorage.clear(); state.navigate.mockReset(); state.roles = ["owner"]; state.pathname = "/d/richardson/profile"; state.platformAdmin = false; state.loading = false; });
const mount = (route: typeof Dealer | typeof Consultant) => { const Page = route.options.component!; return render(<Page />); };
const expectedSalespersonNav = [
  ["Leads", "/c/richardson/leads"],
  ["Conversations", "/c/richardson/conversations"],
  ["Internal Chat", "/c/richardson/internal-chat"],
  ["Calendar", "/c/richardson/calendar"],
  ["Trade-Ins", "/c/richardson/trade-ins"],
  ["Inspect Vehicle", "/c/richardson/inspect"],
  ["Inventory", "/c/richardson/inventory"],
  ["My Profile & Card", "/c/richardson/profile"],
] as const;
function expectExactSalespersonNav(dashboard = false) {
  const links = within(screen.getByRole("navigation", { name: "Workspace" })).getAllByRole("link");
  expect(links.map(link => [link.textContent, link.getAttribute("href")])).toEqual([...(dashboard ? [["Dashboard", "/d/richardson"]] : []), ...expectedSalespersonNav]);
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
  it("keeps exactly the eight salesperson tools and an authorized management return for a dual-role manager", () => {
    state.roles = ["consultant", "sales_manager"]; state.pathname = "/c/richardson/profile"; choose("salesperson"); mount(Consultant);
    expect(screen.getByText("Salesperson workspace")).toBeInTheDocument();
    // A manager working in the salesperson view keeps a way back to the dashboard, above the eight tools.
    expectExactSalespersonNav(true);
    expect(screen.getByRole("heading", { name: "Explore More" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Card & Profile" })).toHaveAttribute("href", "/c/richardson/profile");
    expect(screen.getByRole("link", { name: "Management workspace" })).toHaveAttribute("href", "/d/richardson/team");
    expect(screen.queryByRole("link", { name: "Sales CRM" })).not.toBeInTheDocument();
  });
  it("keeps the same eight tools for a salesperson without granting Team or corporate CRM access", () => {
    state.roles = ["consultant"]; mount(Consultant);
    expectExactSalespersonNav();
    expect(screen.queryByRole("link", { name: "Management workspace" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sales CRM" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("no management access at this dealership");
    cleanup(); state.pathname = "/d/richardson/team"; mount(Dealer);
    expect(screen.getByRole("alert")).toHaveTextContent("Management access is not authorized for Richardson");
    expect(screen.queryByText("Destination page")).not.toBeInTheDocument();
  });
  it("keeps the exact eight-tool salesperson sidebar on legacy shared dealership links", () => {
    state.roles = ["consultant"]; state.pathname = "/d/richardson/leads"; mount(Dealer);
    expect(screen.getByText("Salesperson workspace")).toBeInTheDocument();
    expectExactSalespersonNav();
    expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "AI Team" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Management workspace" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Card & Profile" })).toHaveAttribute("href", "/c/richardson/profile");
  });
  it("keeps the salesperson shell on legacy inspection links", () => {
    state.roles = ["consultant"]; state.pathname = "/d/richardson/inspect"; mount(Dealer);
    expectExactSalespersonNav();
    expect(screen.getByText("Destination page")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Explore More" })).toBeInTheDocument();
  });
  it("sends a salesperson's legacy inventory links to the view-only salesperson inventory", () => {
    state.roles = ["consultant"]; state.pathname = "/d/richardson/inventory"; mount(Dealer);
    expect(screen.getByTestId("redirect")).toHaveTextContent("/c/richardson/inventory");
    cleanup(); state.pathname = "/d/richardson/inventory/0b6f7d1e-1111-4222-8333-944455556666"; mount(Dealer);
    expect(screen.getByTestId("redirect")).toHaveTextContent("/c/richardson/inventory/0b6f7d1e-1111-4222-8333-944455556666");
    for (const path of ["/d/richardson/print", "/d/richardson/inventory/import", "/d/richardson/inventory/new", "/d/richardson/inventory-manager"]) {
      cleanup(); state.pathname = path; mount(Dealer);
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.queryByText("Destination page")).not.toBeInTheDocument();
    }
  });
  it.each(["sales_manager", "general_manager", "general_sales_manager"])("keeps %s on the management inventory tools", role => {
    state.roles = [role]; state.pathname = "/d/richardson/inventory"; mount(Dealer);
    expect(screen.queryByTestId("redirect")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Inventory & Print" })).toHaveAttribute("href", "/d/richardson/print");
  });
});

describe("explicit dealership viewpoint", () => {
  const view = () => screen.getByTestId("view").textContent;
  it("never lists DealerIQ's internal Sales CRM in a dealership workspace, including for a platform administrator", () => {
    for (const [roles, admin, route, path] of [[["owner"], false, Dealer, "/d/richardson"], [[], true, Dealer, "/d/richardson"], [["consultant"], false, Consultant, "/c/richardson/leads"], [["general_manager"], false, Dealer, "/d/richardson/leads"]] as const) {
      cleanup(); state.roles = [...roles]; state.platformAdmin = admin; state.pathname = path; mount(route);
      const links = within(screen.getByRole("navigation", { name: "Workspace" })).getAllByRole("link");
      expect(links.some(l => /sales crm/i.test(l.textContent ?? "") || (l.getAttribute("href") ?? "").startsWith("/sales"))).toBe(false);
    }
  });
  it.each(["/d/richardson/leads", "/d/richardson/leads/0b6f7d1e-1111-4222-8333-944455556666", "/d/richardson/conversations", "/d/richardson"])("keeps a manager's chosen Salesperson view on %s instead of following the address", path => {
    state.roles = ["general_manager"]; state.pathname = path; choose("salesperson"); mount(Dealer);
    expect(view()).toBe("salesperson|owner,manager,salesperson");
    expectExactSalespersonNav(true);
    expect(screen.getByText("Destination page")).toBeInTheDocument();
    expect(chosen()).toBe("salesperson");
  });
  it.each(["/c/richardson/handoffs", "/c/richardson/notifications"])("keeps a manager's management view on the salesperson-only address %s", path => {
    state.roles = ["sales_manager"]; state.pathname = path; mount(Consultant);
    expect(view()).toBe("manager|manager,salesperson");
    expect(screen.getByText("Management workspace")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sales Team" })).toHaveAttribute("href", "/d/richardson/team");
    expect(screen.getByText("Destination page")).toBeInTheDocument();
    expect(state.navigate).not.toHaveBeenCalled();
  });
  it("opens the management page for the same tool when a manager lands on a salesperson address, without changing the view", () => {
    state.roles = ["owner"]; state.pathname = "/c/richardson/leads/0b6f7d1e-1111-4222-8333-944455556666"; choose("owner"); mount(Consultant);
    expect(state.navigate).toHaveBeenCalledWith({ href: "/d/richardson/leads/0b6f7d1e-1111-4222-8333-944455556666", replace: true });
    expect(chosen()).toBe("owner");
  });
  it("keeps a management page closed in Salesperson view until the person switches", () => {
    state.roles = ["owner"]; state.pathname = "/d/richardson/team"; choose("salesperson"); mount(Dealer);
    expect(screen.getByRole("status")).toHaveTextContent("This page is part of the management workspace");
    expect(screen.queryByText("Destination page")).not.toBeInTheDocument();
    expectExactSalespersonNav(true);
    expect(chosen()).toBe("salesperson");
  });
  it("sends Salesperson view to the view-only inventory, calendar and profile", () => {
    state.roles = ["owner"]; choose("salesperson");
    for (const [from, to] of [["inventory", "/c/richardson/inventory"], ["calendar", "/c/richardson/calendar"], ["profile", "/c/richardson/profile"]] as const) {
      cleanup(); state.pathname = `/d/richardson/${from}`; mount(Dealer);
      expect(screen.getByTestId("redirect")).toHaveTextContent(to);
    }
  });
  it("switches only on an explicit choice and remembers it", () => {
    state.roles = ["owner"]; state.pathname = "/d/richardson/team"; mount(Dealer);
    expect(view()).toBe("owner|owner,manager,salesperson"); expect(chosen()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Switch to salesperson" }));
    expect(chosen()).toBe("salesperson");
    expect(state.navigate).toHaveBeenCalledWith({ href: "/c/richardson/leads" });
  });
  it("ignores a saved view above the person's roles and forgets it", () => {
    state.roles = ["consultant"]; state.pathname = "/d/richardson/team"; choose("owner"); mount(Dealer);
    expect(screen.getByRole("alert")).toHaveTextContent("Management access is not authorized for Richardson");
    expect(chosen()).toBeNull();
    cleanup(); choose("manager"); state.pathname = "/c/richardson/leads"; mount(Consultant);
    expect(view()).toBe("salesperson|salesperson"); expectExactSalespersonNav(); expect(chosen()).toBeNull();
  });
  it("forgets a management view after the role is removed, and keeps the choice while roles are still loading", () => {
    state.roles = ["sales_manager"]; state.pathname = "/c/richardson/leads"; choose("salesperson"); state.loading = true; mount(Consultant);
    expect(screen.getByRole("status")).toHaveTextContent("Loading"); expect(chosen()).toBe("salesperson");
    cleanup(); state.loading = false; mount(Consultant);
    expect(view()).toBe("salesperson|manager,salesperson"); expect(chosen()).toBe("salesperson");
    cleanup(); sessionStorage.clear(); choose("manager"); state.roles = ["consultant"]; mount(Consultant);
    expect(view()).toBe("salesperson|salesperson"); expect(chosen()).toBeNull();
  });
  it("keeps one person's or one dealership's choice from applying to another", () => {
    state.roles = ["owner"]; state.pathname = "/d/richardson/leads"; choose("salesperson", "someone-else"); choose("salesperson", "u1", "other-store"); mount(Dealer);
    expect(view()).toBe("owner|owner,manager,salesperson");
    expect(screen.getByText("Management workspace")).toBeInTheDocument();
  });
  it("gives a platform administrator only the administrator and salesperson views, never a dealership role", () => {
    state.roles = []; state.platformAdmin = true; state.pathname = "/d/richardson/team"; choose("owner"); mount(Dealer);
    expect(view()).toBe("platform|platform,salesperson"); expect(chosen()).toBeNull();
  });
});
