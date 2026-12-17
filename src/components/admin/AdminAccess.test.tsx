import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const api = vi.hoisted(() => ({ rpc: vi.fn(), reset: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "owner-1" } }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => api.reset }));
vi.mock("@/lib/admin/admin-reset.functions", () => ({ sendAdminPasswordReset: {} }));
vi.mock("@/components/WorkspaceShell", () => ({
  WorkspaceShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  Denied: ({ message }: { message: string }) => <p>{message}</p>,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  rpc: api.rpc,
  from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) }),
} }));

import { AdminAccess } from "./AdminAccess";

const admins = [
  { user_id: "owner-1", email: "owner@example.test", email_verified: true, last_sign_in_at: null, is_owner: true },
  { user_id: "admin-2", email: "admin@example.test", email_verified: true, last_sign_in_at: null, is_owner: false },
];
function show() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AdminAccess /></QueryClientProvider>);
}
beforeEach(() => {
  api.rpc.mockReset(); api.reset.mockReset();
  api.rpc.mockImplementation(async (name: string) => name === "platform_admin_list" ? { data: admins, error: null } : { data: { status: "ok" }, error: null });
});

describe("Administrator Access editing", () => {
  it("opens Edit for an administrator and requests a reset email for that person only", async () => {
    api.reset.mockResolvedValue({ ok: true, email: "admin@example.test" });
    show();
    const row = (await screen.findByText("admin@example.test")).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("admin@example.test")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Send password reset email" }));
    await waitFor(() => expect(api.reset).toHaveBeenCalledWith({ data: { userId: "admin-2" } }));
    expect(within(dialog).getByRole("button", { name: "Delete administrator access" })).toBeInTheDocument();
  });

  it("never offers to change your own position or delete your own access", async () => {
    show();
    const row = (await screen.findByText("owner@example.test")).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Save position" })).toBeDisabled();
    expect(within(dialog).queryByRole("button", { name: "Delete administrator access" })).toBeNull();
    expect(within(dialog).getByText("You can't remove your own access.")).toBeInTheDocument();
  });
});
