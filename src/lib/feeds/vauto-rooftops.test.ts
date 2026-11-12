import { describe, expect, it } from "vitest";
import { VAUTO_GROUP_ROOFTOPS, assertDistinctRooftopDealers, rooftopAuthorizationState, vautoRooftopSetupSchema } from "./vauto-rooftops";

const ids = [
  "00000000-0000-4000-8000-000000000101",
  "00000000-0000-4000-8000-000000000102",
  "00000000-0000-4000-8000-000000000103",
];
const row = (index: number) => vautoRooftopSetupSchema.parse({
  dealershipId: ids[index], organization: "Owner-supplied group", storeLabel: VAUTO_GROUP_ROOFTOPS[index],
});

describe("multi-rooftop vAuto preparation", () => {
  it("offers Rockwall, Sherman and Richardson without inventing dealership records", () => {
    expect(VAUTO_GROUP_ROOFTOPS).toEqual(["Rockwall", "Sherman", "Volkswagen of Richardson"]);
    expect(row(0).format).toBe("pending"); expect(row(0).providerRooftopId).toBe("");
  });
  it("rejects two rooftops sharing a dealership_id", () => {
    expect(() => assertDistinctRooftopDealers([row(0), row(1), row(2)])).not.toThrow();
    expect(() => assertDistinctRooftopDealers([row(0), row(1), { ...row(2), dealershipId: ids[0]! }])).toThrow(/different existing dealership/);
  });
  it("keeps authorization, source, sample, mapping and imports pending per store", () => {
    expect(rooftopAuthorizationState(row(2))).toEqual({
      dealershipId: ids[2], authorization: "pending", source: "not_created", sample: "format_and_sample_required",
      mapping: "not_reviewed", inventoryImport: "blocked",
    });
  });
  it("does not accept credential fields in the group setup record", () => {
    const parsed = vautoRooftopSetupSchema.parse({ ...row(1), password: "must-not-be-stored", credential: "must-not-be-stored" });
    expect(parsed).not.toHaveProperty("password"); expect(parsed).not.toHaveProperty("credential");
  });
});
