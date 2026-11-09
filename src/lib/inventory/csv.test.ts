import { describe, expect, it } from "vitest";
import { autoMap, errorsToCSV, parseCSV, validateRows } from "./csv";

const VIN1 = "1HGCM82633A004352";
const VIN2 = "2T1BURHE0JC123456";

describe("parseCSV", () => {
  it("rejects truncated quoted CSV instead of importing partial data", () => {
    expect(() => parseCSV('Stock Number,Description\nE36545,"unfinished')).toThrow("unclosed quoted field");
  });
  it("handles quotes, embedded commas and newlines, CRLF and BOM", () => {
    const rows = parseCSV('\uFEFFvin,desc\r\n"A","x, ""y""\nz"\r\n\r\nB,c');
    expect(rows).toEqual([["vin", "desc"], ["A", 'x, "y"\nz'], ["B", "c"]]);
  });
  it("empty file yields no rows", () => {
    expect(parseCSV("")).toEqual([]);
    expect(parseCSV("\n\n , \n")).toEqual([]);
  });
});

describe("autoMap", () => {
  it("maps DealerSync New/Used to condition, Series to trim, and Autowriter Description",()=>{
    expect(autoMap(["DealerId","VIN","Year","Make","Model","Series","New/Used","Stock #","Autowriter Description","Body"])).toEqual({vin:1,stock_number:7,year:2,make:3,model:4,trim_level:5,body_style:9,condition:6,description:8});
  });
  it("maps common dealer headers", () => {
    const m = autoMap(["Stock #", "VIN", "Model Year", "Make", "Model", "Selling Price", "Odometer"]);
    expect(m).toMatchObject({ stock_number: 0, vin: 1, year: 2, make: 3, model: 4, price: 5, mileage: 6 });
  });
});

describe("validateRows", () => {
  it("keeps used/new condition independent of available/sold/pending availability",()=>{
    const mapping=autoMap(["Stock #","New/Used","Availability"]);
    const result=validateRows([["A1","Used","Available"],["A2","New","Sold"],["A3","U","Sale_Pending"]],mapping);
    expect(result.errors).toEqual([]);
    expect(result.valid.map(v=>[v.data.condition,v.data.status])).toEqual([["used","available"],["new","sold"],["used","pending"]]);
  });
  it("fails closed on a legacy New/Used-to-status mapping instead of ignoring it",()=>{
    const result=validateRows([["A1","Used"]],{stock_number:0,status:1});
    expect(result.valid).toHaveLength(0);expect(result.errors[0]?.field).toBe("status");
  });
  it("never derives availability from New/Used or missing records",()=>{
    const result=validateRows([["A1","New"],["A2","Used"]],autoMap(["Stock #","New/Used"]));
    expect(result.errors).toEqual([]);expect(result.valid.map(v=>v.data.condition)).toEqual(["new","used"]);
    expect(result.valid.every(v=>v.data.status===undefined)).toBe(true);
  });
  const headers = ["vin", "stock", "year", "price", "status", "condition"];
  const m = autoMap(headers);
  it("normalizes valid rows", () => {
    const { valid, errors } = validateRows([[VIN1.toLowerCase(), "a1", "2021", "$24,995.00", "In Stock", "Pre-Owned"]], m);
    expect(errors).toEqual([]);
    expect(valid[0]?.data).toEqual({ vin: VIN1, stock_number: "A1", year: 2021, price: 24995, status: "available", condition: "used" });
  });
  it("rejects malformed VIN, missing identity, bad numbers, unknown status", () => {
    const { valid, errors } = validateRows([
      ["BADVIN", "", "", "", "", ""],
      ["", "", "2020", "", "", ""],
      [VIN2, "", "20x1", "-5", "", ""],
      [VIN2, "S9", "", "", "lost", ""],
    ], m);
    expect(valid).toHaveLength(0);
    expect(errors.map((e) => `${e.row}:${e.field}`)).toEqual(["2:vin", "3:vin", "4:year", "4:price", "5:status"]);
  });
  it("flags in-file duplicates by VIN or stock but still sends them for server conflict review", () => {
    const { valid, duplicates } = validateRows([[VIN1, "A1"], [VIN1, "A2"], [VIN2, "A1"]], m);
    expect(valid).toHaveLength(3);
    expect(duplicates.map((d) => [d.row, d.firstRow])).toEqual([[3, 2], [4, 2]]);
  });
  it("downloads errors as CSV", () => {
    expect(errorsToCSV([{ row: 3, field: "vin", message: 'Bad "x"' }])).toBe('row,field,message\n"3","vin","Bad ""x"""');
  });
});

import { autoMap as autoMapType } from "./csv";
describe("DealerSync export headers", () => {
  it("maps New/Used to condition and Type to body style", () => {
    const h = ["Stock Number","VIN","Year","Make","Model","Trim","Type","Price","Mileage","Color","Status","New/Used"];
    const m = autoMapType(h);
    expect(m.condition).toBe(11);
    expect(m.body_style).toBe(6);
  });
});
