import { describe, expect, it } from "vitest";
import { activationReadiness, reviewAuthorizedFile, setupSchema, storageProvider, assertSetupSigner } from "./workflow";
const base = { dealershipId: "11111111-1111-4111-8111-111111111111", legalEntity: "Test dealer", signer: "Test Signer", title: "Owner", signerEmail: "owner@example.com", provider: "DealerSync", providerDealerId: "HiLineMotors", path: "authorized_url", feedUrl: "https://feeds.example.com/inventory.csv", transport: "https_pull", scopeConfirmed: true, photosAuthorized: false, publishPrices: false };
describe("nationwide onboarding safeguards", () => {
  it("requires actual rooftop ownership for authorization acknowledgement", () => {
    expect(() => assertSetupSigner(false, "owner@example.com", "owner@example.com")).toThrow("owner");
    expect(() => assertSetupSigner(true, "owner@example.com", "owner@example.com")).not.toThrow();
  });
  it("binds acknowledgement to the verified account email", () => {
    expect(() => assertSetupSigner(true, "owner@example.com", "different@example.com")).toThrow("verified account");
    expect(() => assertSetupSigner(true, "", "owner@example.com")).toThrow("verified account");
  });
  it("accepts both provider requests and authorized URL paths", () => {
    expect(setupSchema.parse(base).path).toBe("authorized_url");
    expect(setupSchema.parse({ ...base, path: "provider_request", feedUrl: "" }).path).toBe("provider_request");
  });
  it("prepares direct signed delivery without any folder or outbound URL", () => {
    const direct = setupSchema.parse({ ...base, path: "provider_request", transport: "webhook_push", feedUrl: "", format: "csv" });
    expect(direct.transport).toBe("webhook_push"); expect(direct.feedUrl).toBe(""); expect("folderId" in direct).toBe(false);
  });
  it("rejects private addresses and embedded credentials", () => {
    for (const feedUrl of ["https://127.0.0.1/feed", "https://user:password@example.com/feed", "https://feeds.example.com/feed?token=secret", "http://example.com/feed"]) expect(setupSchema.safeParse({ ...base, feedUrl }).success).toBe(false);
    expect(setupSchema.safeParse({ ...base, path: "provider_request", feedUrl: "https://feeds.example.com/feed?token=secret" }).success).toBe(false);
  });
  it("preserves current provider storage without inventing an API", () => {
    expect(storageProvider("DealerSync")).toBe("custom"); expect(storageProvider("Reynolds")).toBe("custom"); expect(storageProvider("vAuto")).toBe("vauto"); expect(storageProvider("CDK")).toBe("cdk");
  });
  it("cannot activate on a sample preview or missing approval", () => {
    expect(activationReadiness({ validImportedRows: 0, signedAuthorization: true, providerApproved: true, egressVerified: true, ingestionEnabled: true }).ready).toBe(false);
    expect(activationReadiness({ validImportedRows: 20, signedAuthorization: false, providerApproved: false, egressVerified: false, ingestionEnabled: false }).blockers).toHaveLength(4);
    expect(activationReadiness({ validImportedRows: 20, signedAuthorization: true, providerApproved: true, egressVerified: true, ingestionEnabled: true }).ready).toBe(true);
  });
  it("preserves Hiline exact DealerID isolation", () => {
    const csv = "DealerID,Stock,Year,Make,Model\nHiLineMotors,H1,2021,BMW,X5";
    expect(reviewAuthorizedFile(csv, "HiLineMotors").result.valid).toHaveLength(1);
    expect(() => reviewAuthorizedFile(csv.replace("HiLineMotors", "OtherDealer"), "HiLineMotors")).toThrow("another rooftop");
    expect(() => reviewAuthorizedFile("Stock,Year,Make,Model\nH1,2021,BMW,X5", "HiLineMotors")).toThrow("DealerID");
  });
  it("reviews generic JSON and XML without network access or inventory writes", () => {
    expect(reviewAuthorizedFile('[{"Stock":"J1","Year":2021,"Make":"BMW","Model":"X5"}]').result.valid).toHaveLength(1);
    expect(reviewAuthorizedFile('<inventory><vehicle><Stock>X1</Stock><Make>BMW</Make></vehicle><vehicle><Stock>X2</Stock><Make>BMW</Make></vehicle></inventory>').result.valid).toHaveLength(2);
  });
});