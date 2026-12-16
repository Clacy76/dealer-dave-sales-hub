import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { EXPORT_CHALLENGE, EXPORT_COPY, EXPORT_STATE, exportPayload, harborCallbackUrl, harborStartUrl, readExportRows, trustedOrigin } from "./export";
import { exchangeGarage, type ExchangeDeps } from "./export.server";

const CODE = "a".repeat(64), VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", STATE = "st_0123456789abcdefXYZ";
const row = (over: Record<string, unknown> = {}) => ({ id: "dq_" + "1".repeat(40), token: "aaaaaaaaaaaaaaa1", saved_at: "2026-12-16T10:00:00+00:00", dealer: "Fixture Store", year: 2025, make: "Fixture", model: "Sedan", trim: "SE", state: "available", ...over });

describe("trusted destination", () => {
  it("accepts only an exact https origin", () => {
    expect(trustedOrigin("https://hs.example.test")).toBe("https://hs.example.test");
    expect(trustedOrigin("https://hs.example.test/")).toBe("https://hs.example.test");
    for (const bad of [undefined, "", "http://hs.example.test", "https://hs.example.test/path", "https://hs.example.test?x=1", "https://user:pw@hs.example.test", "hs.example.test", "javascript:alert(1)", "https://hs.example.test#x"])
      expect(trustedOrigin(bad)).toBeNull();
  });
  it("builds the return address only from the configured origin, with a code or a refusal and the state", () => {
    expect(harborStartUrl("https://hs.example.test")).toBe("https://hs.example.test/dealer-iq");
    expect(harborCallbackUrl("https://hs.example.test", STATE, { code: CODE })).toBe(`https://hs.example.test/dealer-iq/callback?code=${CODE}&state=${STATE}`);
    expect(harborCallbackUrl("https://hs.example.test", STATE, { error: "access_denied" })).toBe(`https://hs.example.test/dealer-iq/callback?error=access_denied&state=${STATE}`);
  });
  it("refuses a state that could carry an address or anything unexpected", () => {
    for (const bad of ["short", "https://evil.example/aaaaaaaaaaaa", "aaaaaaaaaaaaaaaa&redirect=x", "a".repeat(300), "aaaaaaaaaaaaaaaa aaaa"]) {
      expect(EXPORT_STATE.test(bad)).toBe(false);
      expect(harborCallbackUrl("https://hs.example.test", bad, { error: "access_denied" })).toBeNull();
    }
  });
  it("matches the S256 challenge format", () => {
    const challenge = createHash("sha256").update(VERIFIER).digest("base64url");
    expect(challenge).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(EXPORT_CHALLENGE.test(challenge)).toBe(true);
  });
});

describe("export contents", () => {
  it("returns exactly the agreed fields", () => {
    const out = exportPayload(readExportRows({ vehicles: [row()] }), new Map([["aaaaaaaaaaaaaaa1", { price: 24800, photo: "https://cdn.example.test/p.jpg", mileage: 31205 }]]));
    expect(out).toEqual({ version: 1, vehicles: [{ id: "dq_" + "1".repeat(40), year: 2025, make: "Fixture", model: "Sedan", trim: "SE", price: 24800, mileage: 31205, photoUrl: "https://cdn.example.test/p.jpg", dealer: "Fixture Store", availability: "available", savedAt: "2026-12-16T10:00:00.000Z" }] });
    expect(JSON.stringify(out)).not.toContain("aaaaaaaaaaaaaaa1");
  });
  it("includes a note only when the database returned one", () => {
    const withNote = exportPayload(readExportRows({ vehicles: [row({ note: "Check third row" })] }), new Map());
    expect(withNote.vehicles[0]!.note).toBe("Check third row");
    expect("note" in exportPayload(readExportRows({ vehicles: [row()] }), new Map()).vehicles[0]!).toBe(false);
  });
  it("hides the price of a car that is no longer available and drops a non-https photo", () => {
    const out = exportPayload(readExportRows({ vehicles: [row({ state: "sold" })] }), new Map([["aaaaaaaaaaaaaaa1", { price: 24800, photo: "http://x.example/p.jpg", mileage: 0 }]]));
    expect(out.vehicles[0]).toMatchObject({ price: null, photoUrl: null, mileage: null, availability: "sold" });
  });
  it("drops malformed rows rather than guessing", () => {
    expect(readExportRows({ vehicles: [row({ id: "6f1c-internal-uuid" }), row({ state: "weird" }), null] })).toEqual([]);
    expect(readExportRows(null)).toEqual([]);
  });
  it("has Spanish for every line", () => expect(Object.keys(EXPORT_COPY.es).sort()).toEqual(Object.keys(EXPORT_COPY.en).sort()));
});

describe("exchange endpoint", () => {
  const deps = (over: Partial<ExchangeDeps> = {}): ExchangeDeps => ({ origin: () => "https://hs.example.test", redeem: vi.fn(async () => ({ vehicles: [row()] })), extras: vi.fn(async () => new Map()), ...over });
  const post = (body: unknown, headers: Record<string, string> = { "content-type": "application/json" }) => new Request("https://dealer.example.test/api/garage/exchange", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });

  it("fails closed without a configured destination and does not spend the code", async () => {
    const d = deps({ origin: () => null });
    const r = await exchangeGarage(post({ code: CODE, code_verifier: VERIFIER }), d);
    expect(r.status).toBe(503); expect(d.redeem).not.toHaveBeenCalled();
  });
  it("returns the vehicles, uncached, for a valid code and verifier", async () => {
    const d = deps();
    const r = await exchangeGarage(post({ code: CODE, code_verifier: VERIFIER }), d);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(d.redeem).toHaveBeenCalledTimes(1); expect(d.redeem).toHaveBeenCalledWith(CODE, VERIFIER);
    const body = await r.json() as { version: number; vehicles: Record<string, unknown>[] };
    expect(body.version).toBe(1);
    expect(Object.keys(body.vehicles[0]!).sort()).toEqual(["availability", "dealer", "id", "make", "mileage", "model", "photoUrl", "price", "savedAt", "trim", "year"]);
  });
  it("answers every refusal the same way: replayed, expired, wrong verifier or a database error", async () => {
    for (const redeem of [vi.fn(async () => null), vi.fn(async () => { throw new Error("db"); })]) {
      const r = await exchangeGarage(post({ code: CODE, code_verifier: VERIFIER }), deps({ redeem }));
      expect(r.status).toBe(400); expect(await r.json()).toEqual({ error: "invalid_grant" }); expect(r.headers.get("cache-control")).toBe("no-store");
    }
  });
  it("rejects malformed requests before touching the database", async () => {
    const d = deps();
    const cases: [Request, number][] = [
      [new Request("https://dealer.example.test/api/garage/exchange", { method: "GET" }), 405],
      [post({ code: CODE, code_verifier: VERIFIER }, { "content-type": "text/plain" }), 415],
      [post("{not json"), 400], [post({ code: "short", code_verifier: VERIFIER }), 400], [post({ code: CODE, code_verifier: "short" }), 400],
      [post({ code: CODE, code_verifier: VERIFIER, user: "someone" }), 400], [post({ code: CODE, code_verifier: VERIFIER, pad: "x".repeat(4000) }), 413],
    ];
    for (const [req, status] of cases) expect((await exchangeGarage(req, d)).status).toBe(status);
    expect(d.redeem).not.toHaveBeenCalled();
  });
  it("still answers when price and photo lookups fail", async () => {
    const r = await exchangeGarage(post({ code: CODE, code_verifier: VERIFIER }), deps({ extras: vi.fn(async () => { throw new Error("storage"); }) }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { vehicles: { price: unknown }[] }).vehicles[0]!.price).toBeNull();
  });
});
