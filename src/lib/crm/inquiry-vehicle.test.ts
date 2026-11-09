import { describe, expect, it } from "vitest";
import { inquiryVehicleId } from "./inquiry-vehicle";
const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
describe("same customer, different vehicle inquiry", () => {
  it("A then B preserves the first inquiry and reads B on repeat contact", () => {
    expect(inquiryVehicleId({ vehicle_id: A }, A)).toBe(A);
    expect(inquiryVehicleId({ vehicle_id: B }, A)).toBe(B);
    expect(inquiryVehicleId({ facts: { submission: { vehicleId: B } } }, A)).toBe(B);
  });
  it("repeat inquiry without a vehicle never inherits A", () => {
    expect(inquiryVehicleId({ vehicle_id: null }, A)).toBeNull();
    expect(inquiryVehicleId({ facts: { submission: { vehicleId: null } } }, A)).toBeNull();
  });
  it("uses legacy customer link only when no QR inquiry exists", () => {
    expect(inquiryVehicleId(null, A)).toBe(A);
    expect(inquiryVehicleId({ facts: { submission: { vehicleId: "not-an-id" } } }, A)).toBeNull();
  });
});