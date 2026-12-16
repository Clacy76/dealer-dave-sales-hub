import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const m = vi.hoisted(() => ({ note: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/garage/garage.functions", () => ({ garageNote: "note", garageRemove: "remove" }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: string) => (fn === "note" ? m.note : m.remove) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { GarageList } from "./GarageList";
import type { GarageCard } from "@/lib/garage/garage";

const card = (n: number, over: Partial<GarageCard> = {}): GarageCard => ({ id: `00000000-0000-4000-8000-00000000000${n}`, token: `aaaaaaaaaaaaaaa${n}`, savedAt: "2026-12-16T10:00:00Z", notes: `secret note ${n}`, dealer: "Fixture Store", title: `202${n} Fixture Car ${n}`, stock: `S${n}`, state: "available", price: 20000 + n, photo: null, mileage: 30000 + n, ...over });
const show = (cards: GarageCard[], lang: "en" | "es" = "en") => render(<QueryClientProvider client={new QueryClient()}><GarageList cards={cards} lang={lang} /></QueryClientProvider>);

describe("My Garage cards and compare", () => {
  beforeEach(() => { m.note.mockReset().mockResolvedValue({ ok: true }); m.remove.mockReset().mockResolvedValue({ ok: true }); });

  it("shows price, mileage, availability and the private note on each card", () => {
    show([card(1), card(2, { state: "sold", price: null, mileage: null })]);
    const first = screen.getAllByRole("listitem")[0]!;
    expect(within(first).getByText("$20,001")).toBeInTheDocument();
    expect(within(first).getByText("30,001 mi")).toBeInTheDocument();
    expect(within(first).getByText("Available")).toBeInTheDocument();
    expect(within(first).getByText("secret note 1")).toBeInTheDocument();
    const second = screen.getAllByRole("listitem")[1]!;
    expect(within(second).getByText("Sold")).toBeInTheDocument();
    expect(within(second).queryByText(/\$/)).not.toBeInTheDocument();
  });

  it("never puts a note into an Ask DAVE link", () => {
    show([card(1), card(2)]);
    fireEvent.click(screen.getByRole("button", { name: "Compare both vehicles" }));
    const links = screen.getAllByRole("link", { name: /^Ask DAVE about/, hidden: true });
    expect(links).toHaveLength(4);
    for (const a of links) { expect(a.getAttribute("href")).toMatch(/^\/v\/aaaaaaaaaaaaaaa[12]#daive-chat$/); expect(a.outerHTML).not.toContain("secret"); }
  });

  it("edits a note through the shopper-only save and removes only after confirmation", async () => {
    show([card(1)]);
    fireEvent.click(screen.getByRole("button", { name: "Edit note for 2021 Fixture Car 1" }));
    fireEvent.change(screen.getByLabelText("My private notes"), { target: { value: "Check third-row space" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(m.note).toHaveBeenCalledWith({ data: { id: card(1).id, note: "Check third-row space" } }));
    expect(await screen.findByText("Check third-row space")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove 2021 Fixture Car 1 from My Garage" }));
    expect(m.remove).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Remove car" }));
    await waitFor(() => expect(m.remove).toHaveBeenCalledWith({ data: { id: card(1).id } }));
  });

  it("compares both saved cars side by side with their notes", () => {
    show([card(1), card(2, { state: "sold", price: null })]);
    fireEvent.click(screen.getByRole("button", { name: "Compare both vehicles" }));
    const a = screen.getByRole("article", { name: "2021 Fixture Car 1" }), b = screen.getByRole("article", { name: "2022 Fixture Car 2" });
    expect(within(a).getByText("$20,001")).toBeInTheDocument(); expect(within(a).getByText("30,001 mi")).toBeInTheDocument(); expect(within(a).getByText("secret note 1")).toBeInTheDocument();
    expect(within(b).getByText("Sold")).toBeInTheDocument(); expect(within(b).getByText("Not listed")).toBeInTheDocument(); expect(within(b).getByText("secret note 2")).toBeInTheDocument();
  });

  it("asks for exactly two when more than two are saved, and offers no compare for one car", () => {
    const view = show([card(1), card(2), card(3)]);
    expect(screen.queryByRole("button", { name: "Compare both vehicles" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Compare vehicles" }));
    expect(screen.getByRole("button", { name: "Compare these two" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Fixture Car 1/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Fixture Car 3/ }));
    expect(screen.getByRole("checkbox", { name: /Fixture Car 2/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Compare these two" }));
    expect(screen.getByRole("article", { name: "2021 Fixture Car 1" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "2023 Fixture Car 3" })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "2022 Fixture Car 2" })).not.toBeInTheDocument();
    view.unmount();
    show([card(1)]);
    expect(screen.queryByRole("button", { name: /Compare/ })).not.toBeInTheDocument();
  });

  it("uses Spanish labels", () => {
    show([card(1), card(2)], "es");
    expect(screen.getByRole("button", { name: "Comparar ambos vehículos" })).toBeInTheDocument();
    expect(screen.getAllByText("Editar nota")).toHaveLength(2);
  });
});
