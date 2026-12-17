import { describe, expect, it } from "vitest";
import { fileMatches, pickFile } from "./sftp";

describe("bounded SFTP filename matching", () => {
  it("preserves wildcard, question mark, case-insensitive and literal matching", () => {
    expect(fileMatches("MP14690.CSV", { file_pattern: "MP?????.csv", match_keyword: "146" })).toBe(true);
    expect(fileMatches("feed[1].csv", { file_pattern: "feed[1].csv", match_keyword: "" })).toBe(true);
    expect(fileMatches("feed1.csv", { file_pattern: "feed[1].csv", match_keyword: "" })).toBe(false);
    expect(fileMatches("MP14690.CSV", { file_pattern: "*.csv", match_keyword: "other" })).toBe(false);
  });
  it("rejects repeated wildcard near-matches without backtracking", () => {
    expect(fileMatches("a".repeat(250) + "c", { file_pattern: "*a".repeat(60) + "b", match_keyword: "" })).toBe(false);
    expect(fileMatches("a".repeat(250) + "b", { file_pattern: "*a".repeat(60) + "b", match_keyword: "" })).toBe(true);
  });
  it("rejects oversized names and patterns, including direct callers", () => {
    expect(fileMatches("x".repeat(256), { file_pattern: "*", match_keyword: "" })).toBe(false);
    expect(fileMatches("x.csv", { file_pattern: "*".repeat(129), match_keyword: "" })).toBe(false);
  });
  it("still chooses the latest matching file", () => {
    expect(pickFile([{ name: "old.csv", modifiedAt: 1 }, { name: "new.csv", modifiedAt: 2 }], { file_pattern: "*.csv", match_keyword: "" })?.name).toBe("new.csv");
  });
});