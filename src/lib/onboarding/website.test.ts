import { describe, expect, it } from "vitest";
import { emptyOnly, extractDealers, publicAddress, websiteUrl } from "./website";
import { fetchWebsite, MAX_WEBSITE_BYTES, type WebsiteTransport } from "./website-fetch.server";
import { stayOnSetup } from "./setup-routing";
const source = "https://dealer.example.com/";
const html = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
const store = (name = "Fixture Motors") => ({ "@type": "AutoDealer", name, telephone: "+1 (214) 555-0123", url: source, logo: "/logo.png", address: { "@type": "PostalAddress", streetAddress: "10 Main St", addressLocality: "Dallas", addressRegion: "TX", postalCode: "75001" } });
const transport = (get: WebsiteTransport["get"], resolve: WebsiteTransport["resolve"] = async () => ["93.184.215.14"]): WebsiteTransport => ({ get, resolve });
describe("website autofill", () => {
  it("extracts a single dealer and supported fields with source", () => {
    expect(extractDealers(html(store()), source)).toEqual([expect.objectContaining({ name: "Fixture Motors", address: "10 Main St", city: "Dallas", state: "TX", postal: "75001", phone: "+1 (214) 555-0123", logo: "https://dealer.example.com/logo.png", local: true })]);
  });
  it("keeps a dealer group separate from its two local stores", () => {
    const candidates = extractDealers(html({ "@type": "Organization", name: "Fixture Group", subOrganization: [store("North Motors"), store("South Motors")] }), source);
    expect(candidates).toHaveLength(3); expect(candidates.filter(c => c.local).map(c => c.name)).toEqual(["North Motors", "South Motors"]); expect(candidates[0]?.local).toBe(false);
  });
  it("leaves missing data blank rather than inventing contact details", () => {
    const result = extractDealers(html({ "@type": "AutoDealer", name: "Sparse Motors" }), source)[0];
    expect(result?.name).toBe("Sparse Motors"); expect(result?.address).toBeUndefined(); expect(result?.phone).toBeUndefined();
  });
  it("uses microdata contact markup", () => {
    expect(extractDealers('<div itemtype="https://schema.org/AutoDealer"><span itemprop="name">Markup Motors</span><span itemprop="addressLocality">Plano</span></div>', source)[0]).toMatchObject({ name: "Markup Motors", city: "Plano", local: true });
  });
  it("marks metadata-only or JS-only pages uncertain", () => {
    const result = extractDealers('<meta property="og:site_name" content="Group Site">', source)[0];
    expect(result).toMatchObject({ name: "Group Site", local: false }); expect(result?.city).toBeUndefined();
  });
  it("fills only empty fields, including edits made during lookup", () => {
    expect(emptyOnly({ name: "My edit", city: "", phone: "Keep this" }, { name: "Website Name", city: "Dallas", phone: "2145550123", local: true, evidence: "fixture" })).toEqual({ name: "My edit", city: "Dallas", phone: "Keep this" });
  });
  it("normalizes bare domains", () => { expect(websiteUrl("dealer.example.com").href).toBe(source); });
  it.each(["http://127.0.0.1", "http://2130706433", "http://[::1]", "https://localhost", "https://a.local", "file:///etc/passwd", "https://user:password@example.com", "https://example.com:8443", "https://example.com/?token=abc", "bad url", "https://example.com\\@localhost"]) ("rejects unsafe URL %s", input => { expect(() => websiteUrl(input)).toThrow(); });
  it.each(["10.0.0.1", "169.254.169.254", "192.168.1.1", "172.16.0.1", "100.64.0.1", "::ffff:127.0.0.1", "fc00::1", "fe80::1", "0.0.0.0"]) ("blocks private and special address %s", address => { expect(publicAddress(address)).toBe(false); });
  it("rejects mixed public/private DNS before making any connection", async () => {
    let calls = 0;
    await expect(fetchWebsite(source, transport(async () => { calls++; return { status: 200, type: "text/html", html: "" }; }, async () => ["93.184.215.14", "10.0.0.1"]))).rejects.toThrow(/non-public/); expect(calls).toBe(0);
  });
  it("rechecks DNS for redirects and blocks rebinding", async () => {
    let resolveCalls = 0; let getCalls = 0;
    await expect(fetchWebsite(source, transport(async () => { getCalls++; return { status: 302, type: "text/html", location: "/contact", html: "" }; }, async () => ++resolveCalls === 1 ? ["93.184.215.14"] : ["10.0.0.1"]))).rejects.toThrow(/non-public/); expect(getCalls).toBe(1);
  });
  it("rejects private redirect destinations", async () => {
    await expect(fetchWebsite(source, transport(async () => ({ status: 302, location: "http://169.254.169.254/", type: "text/html", html: "" })))).rejects.toThrow(/public/);
  });
  it("bounds redirect loops, received bytes and response type", async () => {
    let calls = 0;
    await expect(fetchWebsite(source, transport(async () => { calls++; return { status: 302, location: "/loop", type: "text/html", html: "" }; }))).rejects.toThrow(/too many/); expect(calls).toBe(4);
    await expect(fetchWebsite(source, transport(async () => ({ status: 200, type: "text/html", html: "x".repeat(MAX_WEBSITE_BYTES + 1) })))).rejects.toThrow(/too large/);
    await expect(fetchWebsite(source, transport(async () => ({ status: 200, type: "application/json", html: "{}" })))).rejects.toThrow(/HTML/);
  });
  it("honors timeout/abort before networking", async () => {
    const abort = new AbortController(); abort.abort(); let calls = 0;
    await expect(fetchWebsite(source, transport(async () => { calls++; return { status: 200, type: "text/html", html: "" }; }), abort.signal)).rejects.toThrow(); expect(calls).toBe(0);
  });
  it("follows a public redirect with the newly resolved pinned address", async () => {
    const used: string[] = [];
    const page = await fetchWebsite(source, transport(async (url, address) => { used.push(address); return url.pathname === "/" ? { status: 301, location: "/contact", type: "text/html", html: "" } : { status: 200, type: "text/html", html: html(store()) }; }));
    expect(page.source).toBe(source + "contact"); expect(used).toEqual(["93.184.215.14", "93.184.215.14"]);
  });
  it("existing members bypass legacy registration setup without creating another store", () => { expect(stayOnSetup(false, true, 1)).toBe(false); });
  it("explicit switching still opens picker", () => { expect(stayOnSetup(true, true, 1)).toBe(true); });
  it("users without membership can review manual setup", () => { expect(stayOnSetup(false, true, 0)).toBe(true); });
});