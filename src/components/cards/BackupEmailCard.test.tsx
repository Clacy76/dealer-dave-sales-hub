import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const db = vi.hoisted(() => ({ saved: null as string | null, requested: null as string | null, rpc: vi.fn(), upsert: vi.fn(), deleted: [] as string[] }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  rpc: db.rpc,
  from: (table: string) => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => {
      const value = table === "staff_recovery_emails" ? db.saved : db.requested;
      return { data: value ? { recovery_email: value } : null, error: null };
    } }) }),
    upsert: (row: unknown) => { db.upsert(table, row); return Promise.resolve({ error: null }); },
    delete: () => ({ eq: async () => { db.deleted.push(table); return { error: null }; } }),
  }),
} }));

import { BackupEmailCard } from "./BackupEmailCard";

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><BackupEmailCard userId="me" accountEmail="rep@store.test" /></QueryClientProvider>);
}

beforeEach(() => { db.saved = null; db.requested = null; db.deleted = []; db.rpc.mockReset(); db.upsert.mockReset(); });

describe("backup email on My Card & Profile", () => {
  it("shows a manager's address as not in use until the person confirms it", async () => {
    db.requested = "added-by-manager@example.test";
    db.rpc.mockResolvedValue({ data: true, error: null });
    show();
    expect(await screen.findByText("added-by-manager@example.test")).toBeInTheDocument();
    expect(screen.getByText("No backup email is in use.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm this email" }));
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith("confirm_my_recovery_email"));
    expect(db.upsert).not.toHaveBeenCalled();
  });

  it("lets the person reject an address that is not theirs without turning it on", async () => {
    db.requested = "someone-else@example.test";
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Not mine" }));
    await waitFor(() => expect(db.deleted).toEqual(["staff_recovery_email_requests"]));
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("saves the person's own address as theirs and refuses their sign-in email", async () => {
    show();
    const field = await screen.findByLabelText("Add a backup email");
    fireEvent.change(field, { target: { value: "Rep@Store.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Save backup email" }));
    const { toast } = await import("sonner");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Use a different email than your sign-in email"));
    expect(db.upsert).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: "Mine@Example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Save backup email" }));
    await waitFor(() => expect(db.upsert).toHaveBeenCalledWith("staff_recovery_emails", expect.objectContaining({ user_id: "me", set_by: "me", recovery_email: "mine@example.test" })));
  });
});
