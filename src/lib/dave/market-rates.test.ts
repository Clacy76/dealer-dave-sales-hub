import { describe, it, expect } from "vitest";
import { marketRateReply, parseSelfReportedScore, bandFor, FINANCE_PREFIX, marketTable } from "./market-rates";
const reply = (msg: string, condition: "new" | "used" | null, language: "en" | "es" = "en") => marketRateReply({ score: parseSelfReportedScore(msg), condition, language });

describe("educational market APR context", () => {
  it("Beacon 550 used matches the owner's example exactly", () => {
    expect(reply("my beacon score is 550", "used")).toBe("With approved credit. This is not final approval. For context, the national used-car average was 19.04% APR for the 501–600 VantageScore band in Q3 2026. Your Beacon score may differ from the score a lender uses. Your actual APR could be higher or lower.");
  });
  it("500 used is 21.54%", () => { expect(reply("beacon 500", "used")).toContain("21.54% APR for the 300–500"); });
  it("band boundaries", () => {
    expect(bandFor(500)?.min).toBe(300); expect(bandFor(501)?.min).toBe(501); expect(bandFor(600)?.max).toBe(600);
    expect(bandFor(660)?.newApr).toBe(9.87); expect(bandFor(661)?.newApr).toBe(6.2); expect(bandFor(780)?.usedApr).toBe(8.85); expect(bandFor(781)?.usedApr).toBe(6.36); expect(bandFor(850)?.newApr).toBe(4.37);
  });
  it("out-of-range or ranged scores ask for clarification", () => {
    expect(parseSelfReportedScore("credit score 900").kind).toBe("ambiguous");
    expect(parseSelfReportedScore("credit is 650-700").kind).toBe("ambiguous");
    expect(reply("score 250", "used")).toMatch(/300 and 850/);
  });
  it("missing score gets the table with no assigned band", () => {
    const r = reply("I don't know my credit score", "used");
    expect(r.startsWith(FINANCE_PREFIX.en)).toBe(true); expect(r).toContain("300–500: new 16.31% / used 21.54%"); expect(r).not.toMatch(/your band/i);
  });
  it("unknown model is compared with an explicit model difference", () => { expect(reply("my score is around 700", "new")).toContain("The score you shared may differ from the score a lender uses"); });
  it("unknown new/used presents both benchmarks", () => { const r = reply("fico 620", null); expect(r).toContain("9.87%"); expect(r).toContain("13.95%"); });
  it("every estimate starts with the disclaimer, in Spanish too", () => {
    for (const r of [reply("beacon 550", "used"), marketTable("en")]) expect(r.startsWith("With approved credit. This is not final approval.")).toBe(true);
    expect(reply("mi puntaje beacon es 550", "used", "es").startsWith("Con crédito aprobado. Esto no es una aprobación final.")).toBe(true);
  });
});

import { vi } from "vitest";
vi.mock("@/lib/vehicles/vpic.server", () => ({ vinSpecifications: async () => null }));
describe("single-car QR text and live voice", () => {
  it("uses the scanned car's condition and the disclaimer first", async () => {
    const { publicVehicleGuidance } = await import("./vehicle-guidance.server");
    const r = await publicVehicleGuidance([{ role: "customer", body: "What interest rate with a beacon score of 550?" }], { condition: "used" } as never, "en");
    expect(r).toBe("With approved credit. This is not final approval. For context, the national used-car average was 19.04% APR for the 501–600 VantageScore band in Q3 2026. Your Beacon score may differ from the score a lender uses. Your actual APR could be higher or lower.");
  });
});
