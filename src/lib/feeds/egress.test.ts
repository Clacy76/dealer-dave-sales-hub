import { afterEach, describe, expect, it, vi } from "vitest";
import { approvedFeedUrl, fetchApprovedFeed } from "./security";

afterEach(() => vi.unstubAllGlobals());
describe("default-deny outbound feed policy", () => {
  it("requires exact explicit host approval", () => {
    expect(approvedFeedUrl("https://feed.example.com/a.csv")).toBeNull();
    expect(approvedFeedUrl("https://feed.example.com/a.csv", ["feed.example.com"])?.hostname).toBe("feed.example.com");
    expect(approvedFeedUrl("https://evil.feed.example.com/a", ["feed.example.com"])).toBeNull();
    expect(approvedFeedUrl("https://feed.example.com.evil.test/a", ["feed.example.com"])).toBeNull();
  });
  it.each(["https://127.0.0.1", "https://169.254.169.254/latest/meta-data", "https://10.1.1.1", "https://[::1]", "https://[::ffff:127.0.0.1]", "https://2130706433", "https://metadata.google.internal", "https://localhost", "https://user:pass@feed.example.com", "https://feed.example.com:8443"])("rejects private/metadata/IP or unsafe URL %s", (url) => {
    expect(approvedFeedUrl(url, [new URL(url).hostname])).toBeNull();
  });
  it("cannot fetch a rebinding hostname even if host approval is supplied", async () => {
    const network = vi.fn(); vi.stubGlobal("fetch", network);
    await expect(fetchApprovedFeed("https://rebind.example.com/feed", ["rebind.example.com"], {})).rejects.toThrow(/egress/);
    expect(network).not.toHaveBeenCalled();
  });
});