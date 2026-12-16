import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: () => { const b: Record<string, unknown> = {}; for (const k of ["select", "eq", "is", "order"]) b[k] = () => b; b["limit"] = () => Promise.resolve({ data: [{ id: "a1", ticket_id: "t-urgent", kind: "new_ticket", priority: "urgent", title: "Urgent ticket DIQ-1001", body: "Fixture Store", created_at: "2026-12-16T10:00:00Z", read_at: null }], error: null, count: 1 }); return b; },
  },
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
import { SupportQueue } from "./SupportQueue";

const item = (o: Record<string, unknown>) => ({ category: "printing_qr", created_at: "2026-12-16T10:00:00Z", last_activity_at: "2026-12-16T10:00:00Z", dealership_id: "d1", dealership_name: "Fixture Store", reporter_name: "Rep One", reporter_email: "rep1@fixture.invalid", unread: 0, ...o });
const queue = { active: 2, urgent_active: 1, matching: 2, stores: [{ id: "d1", name: "Fixture Store" }], items: [
  item({ id: "t-urgent", ticket_number: 1001, subject: "Printer offline", priority: "urgent", status: "open", urgent_active: true, unread: 1 }),
  item({ id: "t-normal", ticket_number: 1002, subject: "Question about leads", priority: "normal", status: "in_progress", urgent_active: false }),
] };
const thread = { viewer: "staff", is_reporter: false, messages: [{ id: "m1", kind: "reply", from_staff: false, body: "It is still offline.", created_at: "2026-12-16T10:05:00Z", mine: false, author: "Rep One" }],
  ticket: { ...queue.items[0], description: "Label printer shows offline.", resolved_at: null } };

function Harness() {
  const [ticket, setTicket] = useState<string | undefined>();
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SupportQueue userId="u1" ticket={ticket} onSelect={setTicket} /></QueryClientProvider>;
}

describe("DealerIQ support queue", () => {
  beforeEach(() => {
    rpc.mockReset();
    rpc.mockImplementation((name: string) => Promise.resolve(
      name === "support_ticket_queue" ? { data: queue, error: null } : name === "support_ticket_thread" ? { data: thread, error: null } : name === "support_alerts_mark_read" ? { data: 0, error: null } : { data: { changed: true }, error: null }));
  });
  it("shows unread and urgent counts, filters in the database, and runs reply and status actions for the opened ticket", async () => {
    render(<Harness />);
    expect(await screen.findByText("Printer offline")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("1 unread");
    expect(screen.getByRole("status").textContent).toContain("1 urgent");
    expect(screen.getByLabelText("1 unread")).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith("support_ticket_queue", { _status: "active" });

    fireEvent.change(screen.getByLabelText("Priority"), { target: { value: "urgent" } });
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("support_ticket_queue", { _status: "active", _priority: "urgent" }));
    fireEvent.change(screen.getByLabelText("Dealership"), { target: { value: "d1" } });
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("support_ticket_queue", { _status: "active", _priority: "urgent", _dealership_id: "d1" }));

    fireEvent.click(screen.getByText("Printer offline"));
    expect(await screen.findByText("It is still offline.")).toBeTruthy();
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("support_alerts_mark_read", { _ticket_id: "t-urgent" }));
    expect(screen.queryByRole("button", { name: "Reopen" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Resolved" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("support_ticket_set_status", { _ticket_id: "t-urgent", _status: "resolved" }));

    fireEvent.change(screen.getByLabelText("Reply to the dealership"), { target: { value: "  On it.  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("support_ticket_reply", expect.objectContaining({ _ticket_id: "t-urgent", _body: "On it." })));
    const sent = rpc.mock.calls.find((c) => c[0] === "support_ticket_reply")?.[1] as Record<string, unknown>;
    expect(Object.keys(sent).sort()).toEqual(["_body", "_request_id", "_ticket_id"]);
  });
  it("explains the two-step requirement instead of showing tickets when the database refuses", async () => {
    rpc.mockImplementation(() => Promise.resolve({ data: null, error: { message: "Platform administrator with two-step verification required" } }));
    render(<Harness />);
    expect((await screen.findByRole("alert")).textContent).toContain("two-step verification");
    expect(screen.queryByText("Printer offline")).toBeNull();
  });
});
