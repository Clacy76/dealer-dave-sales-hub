import { describe, expect, it } from "vitest";
import { parseSourcePhotoUrls, primaryPhoto } from "./source-photos";

describe("parseSourcePhotoUrls", () => {
  it("keeps order, upgrades http to https and removes duplicates", () => {
    const r = parseSourcePhotoUrls("http://img.example.com/a.jpg|https://img.example.com/b.jpg,http://img.example.com/a.jpg");
    expect(r.urls).toEqual(["https://img.example.com/a.jpg", "https://img.example.com/b.jpg"]);
  });
  it("keeps commas inside a URL and rejects private or malformed entries", () => {
    const r = parseSourcePhotoUrls("https://img.example.com/x,y.jpg;http://localhost/a.jpg;https://10.0.0.1/b.jpg");
    expect(r.urls).toEqual(["https://img.example.com/x,y.jpg"]);
    expect(r.rejected).toBe(2);
  });
  it("returns nothing for an empty cell", () => expect(parseSourcePhotoUrls(" ").urls).toEqual([]));
});

describe("primaryPhoto", () => {
  it("prefers the uploaded photo, then the first source URL", () => {
    expect(primaryPhoto("u", ["s"])).toBe("u");
    expect(primaryPhoto(undefined, ["s1", "s2"])).toBe("s1");
    expect(primaryPhoto(undefined, [])).toBeUndefined();
  });
});

import { autoMap, validateRows } from "./csv";
describe("CSV import keeps Photo Url List", () => {
  it("maps vAuto's column and sends ordered https URLs", () => {
    const headers = ["VIN", "Stock #", "Photo Url List"];
    const { valid } = validateRows([["1HGCM82633A004352", "S1", "http://p.example.com/1.jpg|http://p.example.com/2.jpg"]], autoMap(headers));
    expect(valid[0]?.data.source_photo_urls).toEqual(["https://p.example.com/1.jpg", "https://p.example.com/2.jpg"]);
  });
});
