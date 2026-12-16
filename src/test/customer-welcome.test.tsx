import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CustomerWelcome } from "@/components/consumer/CustomerWelcome";
import { WELCOME_KEY } from "@/lib/consumer/welcome";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
let play: ReturnType<typeof vi.fn>;
beforeEach(() => { localStorage.clear(); play = vi.fn(() => Promise.resolve()); HTMLMediaElement.prototype.play = play as never; HTMLMediaElement.prototype.pause = vi.fn(); });
afterEach(cleanup);
const video = () => document.querySelector("video")!;

describe("CustomerWelcome", () => {
  it("shows the greeting, the full uncropped video with native controls, and Skip", async () => {
    const onClose = vi.fn();
    render(<CustomerWelcome open onClose={onClose} language="en" />);
    expect(screen.getByRole("heading", { name: "Hi, welcome to Dealer IQ!" })).toBeTruthy();
    expect(screen.getByText(/A salesperson will bring you the keys\./)).toBeTruthy();
    expect(video().controls).toBe(true);
    expect(video().className).toContain("object-contain");
    expect(video().getAttribute("src")).toMatch(/scan-ask-drive\.mp4$/);
    expect(screen.queryByRole("button", { name: "Scan a vehicle" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(localStorage.getItem(WELCOME_KEY)).toBe("skipped");
    expect(onClose).toHaveBeenCalled();
  });
  it("falls back to muted autoplay, with a visible sound button", async () => {
    play = vi.fn().mockRejectedValueOnce(new Error("blocked")).mockResolvedValue(undefined); HTMLMediaElement.prototype.play = play as never;
    render(<CustomerWelcome open onClose={() => {}} language="en" />);
    expect(await screen.findByRole("button", { name: "Turn sound on" })).toBeTruthy();
    expect(video().muted).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Turn sound on" }));
    expect(video().muted).toBe(false);
  });
  it("offers tap to play when autoplay is blocked entirely", async () => {
    play = vi.fn().mockRejectedValueOnce(new Error("a")).mockRejectedValueOnce(new Error("b")).mockResolvedValue(undefined); HTMLMediaElement.prototype.play = play as never;
    render(<CustomerWelcome open onClose={() => {}} language="en" />);
    fireEvent.click(await screen.findByRole("button", { name: "Tap to play" }));
    expect(play).toHaveBeenCalledTimes(3);
  });
  it("offers the two next steps when the video ends and remembers completion", () => {
    const onScan = vi.fn();
    render(<CustomerWelcome open onClose={() => {}} language="en" onScan={onScan} />);
    fireEvent.ended(video());
    expect(localStorage.getItem(WELCOME_KEY)).toBe("done");
    fireEvent.click(screen.getByRole("button", { name: "Browse inventory" }));
    expect(screen.getByRole("status").textContent).toMatch(/QR code/);
    fireEvent.click(screen.getByRole("button", { name: "Scan a vehicle" }));
    expect(onScan).toHaveBeenCalled();
  });
  it("lets the shopper continue when the video fails", () => {
    render(<CustomerWelcome open onClose={() => {}} language="en" />);
    fireEvent.error(video());
    expect(screen.getByRole("alert").textContent).toMatch(/continue without it/);
    expect(screen.getByRole("link", { name: "Scan a vehicle" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });
  it("is available in Spanish", () => {
    render(<CustomerWelcome open onClose={() => {}} language="es" />);
    expect(screen.getByRole("heading", { name: "¡Hola, bienvenido a Dealer IQ!" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Omitir" })).toBeTruthy();
  });
});
