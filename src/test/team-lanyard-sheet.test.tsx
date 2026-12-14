import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ print: vi.fn(async () => {}), close: vi.fn(), read: vi.fn(async () => ({ data: null, error: null })) }));
vi.mock("@/lib/sales/lanyard", () => ({ printBadges: mocks.print, reserveBadgeWindow: () => ({ opener: {}, close: mocks.close }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.read }) }) }) } }));
import { TeamLanyardSheet } from "@/components/cards/TeamLanyardSheet";
const cards = Array.from({ length: 9 }, (_, i) => ({ user_id: `rep-${i}`, token: `token-${i}`, display_name: `Salesperson ${i + 1}`, title: null, phone: null, email: null }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function open() {
  render(<TeamLanyardSheet cards={cards} dealershipName="Assigned Dealership" />);
  fireEvent.click(screen.getByRole("button", { name: "Print team lanyard sheet" }));
}
describe("Avery team lanyard sheet", () => {
  it("requires a selection and limits a sheet to eight distinct people", async () => {
    open();
    expect(screen.getByRole("button", { name: "Print selected lanyards" })).toBeDisabled();
    for (let n = 1; n <= 8; n++) fireEvent.click(screen.getByRole("checkbox", { name: `Salesperson ${n}` }));
    expect(screen.getByRole("checkbox", { name: "Salesperson 9" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("8 of 8 slots filled — Sheet full");
    fireEvent.click(screen.getByRole("button", { name: "Print selected lanyards" }));
    await waitFor(() => expect(mocks.print).toHaveBeenCalledTimes(1));
    const printed = mocks.print.mock.calls[0] as unknown as [unknown, { token: string; qrUrl: string; dealershipName: string }[], string, string, object];
    expect(printed[1].map(c => c.token)).toEqual(cards.slice(0, 8).map(c => c.token));
    expect(printed[1].every(c => c.dealershipName === "Assigned Dealership" && c.qrUrl.endsWith(`/card/${c.token}`))).toBe(true);
    expect(printed[2]).toBe("avery5390");
    expect(printed[4]).toEqual({ copies: 1, startSlot: 1, alignmentTest: false });
  });
  it("can replace a selected person and clear the draft without printing", () => {
    open();
    for (let n = 1; n <= 8; n++) fireEvent.click(screen.getByRole("checkbox", { name: `Salesperson ${n}` }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Salesperson 1" }));
    expect(screen.getByRole("checkbox", { name: "Salesperson 9" })).toBeEnabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Salesperson 9" }));
    expect(screen.getByRole("list", { name: "Sheet slots" }).lastElementChild).toHaveTextContent("Salesperson 9");
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.getByRole("status")).toHaveTextContent("0 of 8 slots filled");
    expect(mocks.print).not.toHaveBeenCalled();
  });
  it("closes the print window and reports a failed card read", async () => {
    mocks.read.mockRejectedValueOnce(new Error("read denied"));
    open();
    fireEvent.click(screen.getByRole("checkbox", { name: "Salesperson 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Print selected lanyards" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("could not be prepared"));
    expect(mocks.close).toHaveBeenCalled();
    expect(mocks.print).not.toHaveBeenCalled();
  });
});