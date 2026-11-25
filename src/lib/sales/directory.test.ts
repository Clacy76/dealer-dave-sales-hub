import { describe, expect, it } from "vitest";
import {
  attachExistingLeads,
  buildDealershipQuery,
  normalizeBusinessText,
  parseGoogleDealerships,
  safeBusinessWebsite,
  sameDirectoryDealership,
  type DirectoryDealership,
} from "./directory";

const place: DirectoryDealership = {
  placeId: "place-plano-1",
  name: "Example Toyota of Plano",
  address: "123 Main St, Plano, TX 75024, USA",
  city: "Plano",
  state: "TX",
  phone: "(972) 555-0100",
  website: "https://dealer.example/",
  mapsUrl: "https://maps.google.com/?cid=1",
};

describe("Sales dealership directory", () => {
  it("builds bounded Plano searches for independent and franchise used-car stores", () => {
    expect(buildDealershipQuery({ keyword: "", location: "Plano, TX", kind: "independent" })).toBe("independent used car dealership near Plano, TX");
    expect(buildDealershipQuery({ keyword: "Toyota", location: "75024", kind: "franchise" })).toBe("Toyota franchise new and used car dealership near 75024");
  });

  it("parses only real returned public business fields", () => {
    const parsed = parseGoogleDealerships({ places: [{
      id: "abc",
      displayName: { text: "Plano Used Cars" },
      formattedAddress: "100 Legacy Dr, Plano, TX 75024, USA",
      nationalPhoneNumber: "(972) 555-0111",
      websiteUri: "https://cars.example",
      addressComponents: [
        { longText: "Plano", types: ["locality"] },
        { longText: "Texas", shortText: "TX", types: ["administrative_area_level_1"] },
      ],
    }] });
    expect(parsed).toEqual([{ placeId: "abc", name: "Plano Used Cars", address: "100 Legacy Dr, Plano, TX 75024, USA", city: "Plano", state: "TX", phone: "(972) 555-0111", website: "https://cars.example/", mapsUrl: null }]);
  });

  it("omits closed and incomplete directory entries instead of inventing fields", () => {
    expect(parseGoogleDealerships({ places: [
      { id: "closed", displayName: { text: "Closed Cars" }, formattedAddress: "1 Main St", businessStatus: "CLOSED_PERMANENTLY" },
      { id: "missing-name", formattedAddress: "2 Main St" },
    ] })).toEqual([]);
    expect(parseGoogleDealerships({})).toEqual([]);
  });

  it("reopens the same source ID and exact name/address without merging distinct franchise rooftops", () => {
    const saved = { id: "lead-1", store_name: place.name, address_line: place.address, source_provider: "google_maps", source_reference: place.placeId };
    expect(sameDirectoryDealership(place, saved)).toBe(true);
    expect(sameDirectoryDealership({ ...place, placeId: "new-id" }, saved)).toBe(true);
    expect(sameDirectoryDealership({ ...place, placeId: "other", address: "456 Other Ave, Plano, TX 75024, USA" }, saved)).toBe(false);
    expect(sameDirectoryDealership({ ...place, placeId: "other", address: "456 Other Ave, Dallas, TX 75201, USA" }, saved)).toBe(false);
    expect(attachExistingLeads([place], [saved])[0]?.existingProspectId).toBe("lead-1");
  });

  it("normalizes harmless punctuation but never treats name-only as a duplicate", () => {
    expect(normalizeBusinessText("Example-Toyota, Plano")).toBe("example toyota plano");
    expect(sameDirectoryDealership(place, { id: "lead-2", store_name: place.name, address_line: null, source_provider: null, source_reference: null })).toBe(false);
  });

  it("accepts only HTTP(S) business websites", () => {
    expect(safeBusinessWebsite("https://dealer.example/path")).toBe("https://dealer.example/path");
    expect(safeBusinessWebsite("javascript:alert(1)")).toBeNull();
    expect(safeBusinessWebsite("not a URL")).toBeNull();
  });
});
