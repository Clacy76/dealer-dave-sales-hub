import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ServiceQrTraffic } from "./ServiceQrTraffic";
import { readServiceTraffic } from "@/lib/traffic/traffic";
import { SERVICE_QR_TRAFFIC_READY } from "@/lib/release-gates";

afterEach(cleanup);

describe("Service QR on Digital Lot Traffic", () => {
  it("stays switched off until the database change is approved and applied", () => { expect(SERVICE_QR_TRAFFIC_READY).toBe(false); });
  it("shows no numbers at all while separate counting is off", () => {
    render(<ServiceQrTraffic data={null} />);
    expect(screen.getByRole("status").textContent).toMatch(/not counted separately yet.*included under Showroom QR/);
    expect(screen.queryByRole("table")).toBeNull(); expect(screen.queryByText("0")).toBeNull(); expect(screen.queryByRole("button")).toBeNull();
  });
  it("shows scans, visits and the four placements once the database reports them", () => {
    const onView = vi.fn();
    render(<ServiceQrTraffic onView={onView} data={readServiceTraffic({ by_placement: [{ placement: "pickup_postcard", scans: 2, visits: 1, chats: 2, requests: 1 }, { placement: "check_in", scans: 1, visits: 4, chats: 0, requests: 0 }, { placement: "mystery", scans: 6 }] })} />);
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").map((c) => c.textContent).join(","));
    expect(within(screen.getByRole("table")).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Check-in", "Lounge", "Cashier / exit", "Pickup postcard", "Placement not set"]);
    expect(rows).toEqual(["1,4,0,0", "0,0,0,0", "0,0,0,0", "2,1,2,1", "6,0,0,0"]);
    expect(screen.getByText("QR scans").nextElementSibling?.textContent).toBe("9"); expect(screen.getByText("Guest visits", { selector: "dt" }).nextElementSibling?.textContent).toBe("5");
    expect(screen.getByText(/never added together/)).toBeTruthy(); expect(screen.getByText(/Appraisal requests and offers are not counted here yet/)).toBeTruthy();
    screen.getByRole("button", { name: "View service guests" }).click(); expect(onView).toHaveBeenCalledOnce();
  });
});
