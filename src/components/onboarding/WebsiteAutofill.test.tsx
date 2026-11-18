import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { extractDealers } from "@/lib/onboarding/website";
import { WebsiteAutofill } from "./WebsiteAutofill";
const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => lookup, createServerFn: () => ({ middleware: () => ({ inputValidator: () => ({ handler: () => ({}) }) }) }) }));
vi.mock("@/lib/onboarding/website.functions", () => ({ lookupDealerWebsite: {} }));
const source = "https://fixture.example.com/";
const dealer = (name: string) => ({ "@type": "AutoDealer", name, url: source, address: { streetAddress: "10 Main St", addressLocality: "Plano", addressRegion: "TX", postalCode: "75001" }, telephone: "214-555-0123" });
function mount() {
  const ref = createRef<HTMLFormElement>();
  render(<form ref={ref}><WebsiteAutofill form={ref} /><input name="name" aria-label="Store name" defaultValue="Owner edit" /><input name="city" aria-label="City" /><input name="address" aria-label="Address" /><input name="state" /><input name="postal" /><input name="phone" /><input name="website" /></form>);
  fireEvent.change(screen.getByLabelText("Dealership website"), { target: { value: "fixture.example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Fetch details" }));
}
beforeEach(() => lookup.mockReset());
describe("website autofill form", () => {
  it("fills extracted single-store fields and preserves user edits", async () => {
    lookup.mockResolvedValue({ ok: true, source, candidates: extractDealers(`<script type="application/ld+json">${JSON.stringify(dealer("Fixture Motors"))}</script>`, source) });
    mount();
    await screen.findByRole("status");
    expect((screen.getByLabelText("Store name") as HTMLInputElement).value).toBe("Owner edit");
    expect((screen.getByLabelText("City") as HTMLInputElement).value).toBe("Plano");
    expect((screen.getByLabelText("Address") as HTMLInputElement).value).toBe("10 Main St");
  });
  it("multiple local stores do not fill until a candidate is selected", async () => {
    lookup.mockResolvedValue({ ok: true, source, candidates: extractDealers(`<script type="application/ld+json">${JSON.stringify([dealer("North Motors"), dealer("South Motors")])}</script>`, source) });
    mount();
    await screen.findByText("North Motors");
    expect((screen.getByLabelText("City") as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getAllByRole("button", { name: "Use these details" })[1] as HTMLElement);
    await waitFor(() => expect((screen.getByLabelText("City") as HTMLInputElement).value).toBe("Plano"));
  });
  it("a failed website lookup keeps all existing form data", async () => {
    lookup.mockResolvedValue({ ok: false, error: "Website unavailable. Enter details manually." });
    mount();
    await screen.findByRole("alert");
    expect((screen.getByLabelText("Store name") as HTMLInputElement).value).toBe("Owner edit");
    expect((screen.getByLabelText("City") as HTMLInputElement).value).toBe("");
  });
});