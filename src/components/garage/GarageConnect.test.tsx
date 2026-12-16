import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const m = vi.hoisted(() => ({ user: null as null | Record<string, unknown>, list: vi.fn(), dest: vi.fn(), approve: vi.fn(), cancel: vi.fn() }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: m.user, loading: false }) }));
vi.mock("@/lib/garage/garage.functions", () => ({ garageSave: "save", garageList: "list", garageNote: "note", garageRemove: "remove" }));
vi.mock("@/lib/garage/export.functions", () => ({ garageExportDestination: "dest", garageConnectApprove: "approve", garageConnectCancel: "cancel" }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: string) => ({ list: m.list, dest: m.dest, approve: m.approve, cancel: m.cancel } as Record<string, unknown>)[fn] ?? vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signInWithOtp: vi.fn(), verifyOtp: vi.fn() } } }));
vi.mock("@/components/legal/PolicyLinks", () => ({ PolicyLinks: () => null }));
import { GarageConnect, SendToHarborShield } from "./GarageConnect";

const STATE = "st_0123456789abcdefXYZ", CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const verified = { id: "u1", email: "shopper@example.com", email_confirmed_at: "2026-12-16T00:00:00Z", is_anonymous: false };
const card = (id: string, title: string, notes = "") => ({ id, token: "aaaaaaaaaaaaaaa1", savedAt: "2026-12-16T10:00:00Z", notes, dealer: "Fixture Store", title, stock: "S1", state: "available", price: 24800, photo: null, mileage: 100 });
const go = vi.fn();
const show = (props: Partial<Parameters<typeof GarageConnect>[0]> = {}) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
  <GarageConnect state={STATE} challenge={CHALLENGE} lang="en" go={go} {...props} /></QueryClientProvider>);

describe("HarborShield 360 import consent", () => {
  beforeEach(() => {
    go.mockReset(); m.user = verified;
    m.dest.mockReset().mockResolvedValue({ start: "https://hs.example.test/dealer-iq", host: "hs.example.test" });
    m.list.mockReset().mockResolvedValue([card(A, "2024 Fixture Truck", "ZEBRA SECRET"), card(B, "2023 Fixture Coupe")]);
    m.approve.mockReset().mockResolvedValue({ redirect: "https://hs.example.test/dealer-iq/callback?code=c&state=" + STATE });
    m.cancel.mockReset().mockResolvedValue({ redirect: "https://hs.example.test/dealer-iq/callback?error=access_denied&state=" + STATE });
  });
  afterEach(cleanup);

  it("starts with nothing chosen and notes off, names the destination, and never shows note text", async () => {
    show();
    expect(await screen.findByText(/HarborShield 360 \(hs\.example\.test\)/)).toBeInTheDocument();
    const boxes = await screen.findAllByRole("checkbox");
    expect(boxes).toHaveLength(3);
    for (const b of boxes) expect((b as HTMLInputElement).checked).toBe(false);
    expect(screen.getByRole("button", { name: "Send 0 cars" })).toBeDisabled();
    expect(screen.queryByText(/ZEBRA SECRET/)).toBeNull();
    expect(m.approve).not.toHaveBeenCalled();
  });
  it("sends only the chosen car, without notes unless ticked, and leaves only to the address the server returned", async () => {
    show();
    fireEvent.click(await screen.findByRole("checkbox", { name: /2023 Fixture Coupe/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send 1 car" }));
    await waitFor(() => expect(go).toHaveBeenCalledWith("https://hs.example.test/dealer-iq/callback?code=c&state=" + STATE));
    expect(m.approve).toHaveBeenCalledTimes(1);
    expect(m.approve).toHaveBeenCalledWith({ data: { state: STATE, challenge: CHALLENGE, items: [B], includeNotes: false } });
  });
  it("select all plus the notes box sends both cars with notes", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Select all" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Include my private notes/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send 2 cars" }));
    await waitFor(() => expect(m.approve).toHaveBeenCalledWith({ data: { state: STATE, challenge: CHALLENGE, items: [A, B], includeNotes: true } }));
  });
  it("cancel returns a refusal and authorizes nothing", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(go).toHaveBeenCalledWith("https://hs.example.test/dealer-iq/callback?error=access_denied&state=" + STATE));
    expect(m.approve).not.toHaveBeenCalled();
  });
  it("asks an unverified visitor to verify and loads no saved cars", async () => {
    m.user = null; show();
    expect(await screen.findByText("Verify your email to choose which saved cars to send.")).toBeInTheDocument();
    expect(m.list).not.toHaveBeenCalled();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
  it("fails closed when no destination is configured, and on a malformed request, without redirecting", async () => {
    m.dest.mockResolvedValue({ start: null, host: null });
    show();
    expect(await screen.findByRole("alert")).toHaveTextContent("not available yet");
    cleanup(); m.dest.mockResolvedValue({ start: "https://hs.example.test/dealer-iq", host: "hs.example.test" });
    show({ state: "https://evil.example/aaaaaaaaaaaa" });
    expect(await screen.findByRole("alert")).toHaveTextContent("not valid");
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(go).not.toHaveBeenCalled(); expect(m.cancel).not.toHaveBeenCalled();
  });
  it("is available in Spanish", async () => {
    show({ lang: "es" });
    expect(await screen.findByRole("checkbox", { name: /Incluir mis notas privadas/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
  });
  it("Send to HarborShield 360 opens the configured page in a new tab with no data, and hides when unconfigured", async () => {
    const wrap = () => render(<QueryClientProvider client={new QueryClient()}><SendToHarborShield lang="en" /></QueryClientProvider>);
    wrap();
    const link = await screen.findByRole("link", { name: /Send to HarborShield 360/ });
    expect(link.getAttribute("href")).toBe("https://hs.example.test/dealer-iq");
    expect(link.getAttribute("target")).toBe("_blank"); expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    cleanup(); m.dest.mockResolvedValue({ start: null, host: null });
    wrap();
    await waitFor(() => expect(m.dest).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("link")).toBeNull();
  });
});
