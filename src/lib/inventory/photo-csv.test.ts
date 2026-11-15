import { describe, expect, it } from "vitest";
import { DEALERSYNC_PHOTO_RIGHTS, diagnosePhotoCell, HILINE_PHOTO_DEALERSHIP as id, reviewPhotoCsv } from "./photo-csv";
const vehicle = { id: "vehicle-1", dealership_id: id, vin: null, stock_number: "A1" };
const existing = [vehicle];
const csv = (value: string) => `DealerID,Stock #,Photos\nHiLineMotors,A1,${value}`;
const check = (text: string, separator = "single") => reviewPhotoCsv(text, ["Photos"], separator, existing, id, true);
describe("HiLine local photo review", () => {
  it("records November 13 download/store/display permission without a provider rate limit", () => {
    expect(DEALERSYNC_PHOTO_RIGHTS).toMatchObject({ confirmedOn: "2026-11-13", download: true, store: true, display: true, providerRateLimit: null });
  });
  it("approves only the confirmed DealerSync source without unlocking downloads", () => {
    const r = check(csv("https://images.dealersync.com/a"));
    expect(r.approved).toBe(1); expect(r.downloadEnabled).toBe(false);
    expect(check(csv("https://unapproved.example/a")).approved).toBe(0);
  });
  it("counts selected photo URLs without importing or approving unknown hosts", () => {
    const r = check(csv("https://images.example.com/one.jpg|https://images.example.com/two.jpg"), "|");
    expect(r.matched).toBe(1); expect(r.urls).toBe(2); expect(r.approved).toBe(0); expect(r.imported).toBe(0); expect(r.downloadEnabled).toBe(false);
  });
  it("requires an actual selected photo column, not an inferred zero", () => {
    expect(() => reviewPhotoCsv(csv(""), [], "single", existing, id, false)).toThrow(/Select the actual/);
    expect(check(csv("")).urls).toBe(0);
  });
  it("rejects private hosts, IPs, HTTP and credential URLs", () => {
    const r = check(csv("https://127.0.0.1/a|https://localhost/a|http://public.example/a|https://u:p@public.example/a|https://a.internal/a|https://[::1]/a"), "|");
    expect(r.rejected).toBe(6); expect(r.urls).toBe(0);
  });
  it("rejects mixed or missing DealerID and other dealerships", () => {
    expect(() => check(csv("").replace("HiLineMotors", "Other"))).toThrow(/exact DealerID/);
    expect(() => check("Stock #,Photos\nA1,")).toThrow(/exact DealerID/);
    expect(() => reviewPhotoCsv(csv(""), ["Photos"], "single", existing, "other", true)).toThrow(/HiLine-only/);
  });
  it("never matches another rooftop's stock", () => {
    const r = reviewPhotoCsv(csv("https://images.example.com/a.jpg"), ["Photos"], "single", [{ ...vehicle, dealership_id: "other" }], id, true);
    expect(r.unmatched).toBe(1); expect(r.urls).toBe(0);
  });
  it("rejects duplicate identities", () => {
    expect(() => check(csv("") + "\nHiLineMotors,A1,")).toThrow(/unique/);
  });
  it("preserves existing records and reports conflicting VIN/stock instead of matching", () => {
    const before = JSON.stringify(existing); check(csv("https://images.example.com/a.jpg")); expect(JSON.stringify(existing)).toBe(before);
    const r = reviewPhotoCsv("DealerID,VIN,Stock #,Photos\nHiLineMotors,1HGCM82633A004352,A1,https://images.example.com/a.jpg", ["Photos"], "single", [{ ...vehicle, vin: "1HGCM82633A004353" }], id, true);
    expect(r.conflicts).toBe(1); expect(r.matched).toBe(0);
  });
  const quoted = (value: string) => csv(`"${value.replaceAll('"', '""')}"`);
  it.each(["|", ";", ",", "\n"])("auto-detects %s boundaries without rejecting HTTPS lists", delimiter => {
    const r = check(quoted(`https://images.example.com/a${delimiter}https://images.example.com/b`), "auto");
    expect(r.urls).toBe(2); expect(r.rejected).toBe(0); expect(r.schemes.https).toBe(2);
  });
  it("diagnoses default single-cell rejection separately from actual HTTPS tokens", () => {
    const r = check(quoted("https://images.example.com/a;https://images.example.com/b"));
    expect(r.schemes.https).toBe(2); expect(r.httpsReasons["Unsplit list / unsupported format"]).toBe(1);
    expect(r.recommendation).toContain("Auto-detect");
  });
  it("counts all-HTTP photos without silently upgrading them", () => {
    const r = check(quoted("http://images.example.com/a,http://images.example.com/b"), "auto");
    expect(r.schemes.http).toBe(2); expect(r.urls).toBe(0); expect(r.reasons["HTTP (not upgraded)"]).toBe(2);
    expect(r.recommendation).toContain("All detected URLs are HTTP");
  });
  it("parses JSON string arrays and rejects other JSON shapes", () => {
    const r = check(quoted(JSON.stringify(["https://images.example.com/a", "http://images.example.com/b"])), "auto");
    expect(r.urls).toBe(1); expect(r.rejected).toBe(1); expect(r.formats["JSON array"]).toBe(1);
    expect(check(quoted('[{"url":"https://images.example.com/a"}]'), "auto").urls).toBe(0);
    expect(check(quoted('["https://images.example.com/a"'), "auto").rejected).toBe(1);
  });
  it("never adds HTTPS to protocol-relative URLs", () => {
    const r = check(quoted("//images.example.com/a|https://images.example.com/b"), "auto");
    expect(r.schemes.protocolRelative).toBe(1); expect(r.urls).toBe(1);
    expect(r.reasons["Protocol-relative (HTTPS not explicit)"]).toBe(1);
  });
  it("preserves commas and semicolons inside a single URL's path/query", () => {
    const r = check(quoted("https://images.example.com/a,b;c?size=1,2;3"), "auto");
    expect(r.urls).toBe(1); expect(r.formats["Single URL"]).toBe(1);
  });
  it("reports concrete HTTPS safety failures and maintains default-deny approval", () => {
    const values = ["https://u:p@images.example.com/a", "https://images.example.com:444/a", "https://images.example.com/a#x", "https://127.0.0.1/a", "https://images.example.com/a b", `https://images.example.com/${"a".repeat(2048)}`];
    const r = check(quoted(values.join("|")), "auto");
    expect(r.rejected).toBe(6); expect(r.urls).toBe(0); expect(r.approved).toBe(0);
    expect(r.httpsReasons).toEqual({ "Embedded credentials": 1, "Disallowed port": 1, "URL fragment": 1, "Private / local / IP / invalid host": 1, "Malformed URL / whitespace": 1, "Too long (>2,048 characters)": 1 });
  });
  it("redacts host, paths, queries, credentials and arbitrary data from structures", () => {
    const r = diagnosePhotoCell('https://secret:password@private.example/PRIVATEVIN?token=SECRET;https://private.example/PRIVATEVIN');
    expect(r.structure).toBe("https://[host]/[redacted] [delimiter] https://[host]/[redacted]");
    expect(diagnosePhotoCell("PRIVATEVIN SECRET").structure).toBe("[unrecognized value]");
  });
});