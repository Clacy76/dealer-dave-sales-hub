import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
const state = vi.hoisted(() => ({ roles: ["consultant"] as string[] }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a> }));
vi.mock("@/lib/use-workspace", () => ({ useWorkspace: () => ({ roles: state.roles }) }));
vi.mock("@/components/inventory/VehicleQrDialog", () => ({ VehicleQrDialog: () => <button>Generate QR</button> }));
const vehicle = { id: "v1", vin: "1HGCM82633A004352", stock_number: "S1", make: "Honda", model: "Accord", year: 2020, trim_level: null, exterior_color: null, status: "available", condition: "used", price: 20000, mileage: 1000, missing_since: null, created_at: "2026-01-01", vehicle_photos: [], source_photo_urls: [] };
vi.mock("@tanstack/react-query", () => ({ useQuery: (o: { queryKey: unknown[] }) => (o.queryKey[0] === "cover-urls" ? { data: {} } : { data: [vehicle], isLoading: false, error: null }) }));
vi.mock("@/lib/inventory/queries", async (orig) => ({ ...(await orig<object>()), vehiclesQuery: () => ({ queryKey: ["vehicles"] }), signedPhotoUrls: async () => ({}) }));
import { InventoryList } from "@/components/inventory/InventoryList";
afterEach(() => { cleanup(); state.roles = ["consultant"]; });

describe("salesperson inventory is view only", () => {
  it.each([["consultant"], ["sales_manager"], ["general_manager"], ["owner"]])("shows no QR, sticker or print controls in salesperson view for %s", role => {
    state.roles = [role];
    render(<InventoryList dealershipId="d1" viewOnly />);
    expect(screen.getByText("1 of 1 vehicles")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Generate QR" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Vehicle QR stickers" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Honda/ })).toHaveAttribute("href", "/c/$dealershipId/inventory/$vehicleId");
  });
  it("keeps QR and sticker tools for a manager in the management inventory", () => {
    state.roles = ["sales_manager"];
    render(<InventoryList dealershipId="d1" linkBase="/d" />);
    expect(screen.getByRole("button", { name: "Generate QR" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Vehicle QR stickers" })).toHaveAttribute("href", "/d/$dealershipId/print");
  });
});
