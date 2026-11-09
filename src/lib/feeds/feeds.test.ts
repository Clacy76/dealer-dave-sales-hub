import { describe, it, expect } from "vitest";
import { parseFeed, detectFormat, autoMapFeed, mappingToNames, mappingFromNames, missingRequired } from "./parse";
import { safeFeedUrl, verifyWebhook, webhookSignature, backoffMinutes } from "./security";

describe("feed parsing", () => {
  it("detects formats", () => {
    expect(detectFormat("[{}]")).toBe("json");
    expect(detectFormat("<inventory/>")).toBe("xml");
    expect(detectFormat("vin,stock")).toBe("csv");
  });
  it("parses nested JSON vehicle lists and maps provider-style keys", () => {
    const p = parseFeed(JSON.stringify({ meta: { n: 2 }, data: { vehicles: [{ VIN: "1HGCM82633A004352", StockNumber: "A1", InternetPrice: 21000, photos: [{ url: "https://x/1.jpg" }] }, { VIN: "2HGCM82633A004353", StockNumber: "A2", InternetPrice: 22000 }] } }));
    expect(p.format).toBe("json"); expect(p.rows).toHaveLength(2); expect(p.recordPath).toBe("data.vehicles");
    const m = autoMapFeed(p.headers);
    expect(p.headers[m.vin!]).toBe("VIN"); expect(p.headers[m.stock_number!]).toBe("StockNumber");
    expect(p.rows[0]![p.headers.indexOf("photos")]).toBe("https://x/1.jpg");
  });
  it("parses repeated XML records with CDATA and entities", () => {
    const p = parseFeed(`<?xml version="1.0"?><inventory><vehicle><vin>1HGCM82633A004352</vin><stock>A1</stock><make><![CDATA[Honda & Co]]></make></vehicle><vehicle><vin>2HGCM82633A004353</vin><stock>A2</stock><make>Toyota &amp; Co</make></vehicle></inventory>`);
    expect(p.format).toBe("xml"); expect(p.rows).toHaveLength(2);
    expect(p.rows[1]![p.headers.indexOf("make")]).toBe("Toyota & Co");
  });
  it("rejects empty feeds and requires an identity column", () => {
    expect(() => parseFeed("  ")).toThrow();
    expect(missingRequired({ price: "Price" })).toEqual(["VIN or stock number"]);
    expect(missingRequired({ vin: "VIN" })).toEqual([]);
  });
  it("saved mappings survive column reordering", () => {
    const names = mappingToNames({ vin: 0, price: 1 }, ["VIN", "Price"]);
    expect(mappingFromNames(names, ["Price", "Other", "VIN"])).toEqual({ vin: 2, price: 0 });
  });
  it("rejects unsupported legacy targets and missing columns rather than ignoring them",()=>{
    expect(()=>mappingFromNames({series:"Series"},["Series"])).toThrow("Unsupported");
    expect(()=>mappingFromNames({status:"New/Used"},["New/Used"])).toThrow("Condition");
    expect(()=>mappingFromNames({status:"Availability"},["New/Used"])).toThrow("missing");
    expect(mappingFromNames({condition:"New/Used",status:"Availability"},["New/Used","Availability"])).toEqual({condition:0,status:1});
  });
});

describe("feed security", () => {
  it("only allows public https hosts", () => {
    expect(safeFeedUrl("https://feeds.example.com/inv.csv")).not.toBeNull();
    for (const bad of ["http://feeds.example.com/x", "https://localhost/x", "https://10.0.0.1/x", "https://user:pw@example.com/x", "https://metadata.internal/x", "https://example.com:8443/x"]) expect(safeFeedUrl(bad)).toBeNull();
  });
  it("verifies signed webhooks and rejects tampering, stale timestamps and missing ids", async () => {
    const now = 1_800_000_000; const ts = String(now); const body = '{"vehicles":[]}';
    const sig = await webhookSignature("s3cret", ts, body);
    expect(await verifyWebhook("s3cret", { timestamp: ts, signature: sig, delivery: "delivery-0001" }, body, now)).toBeNull();
    expect(await verifyWebhook("s3cret", { timestamp: ts, signature: sig, delivery: "delivery-0001" }, body + " ", now)).toBe("Invalid signature");
    expect(await verifyWebhook("s3cret", { timestamp: String(now - 301), signature: sig, delivery: "delivery-0001" }, body, now)).toMatch(/window/);
    expect(await verifyWebhook("s3cret", { timestamp: ts, signature: sig, delivery: null }, body, now)).toMatch(/Missing/);
  });
  it("backs off retries and caps at a day", () => {
    expect(backoffMinutes(1, 15)).toBe(15); expect(backoffMinutes(3, 15)).toBe(60); expect(backoffMinutes(20, 15)).toBe(1440);
  });
});
