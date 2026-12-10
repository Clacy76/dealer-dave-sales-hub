import { describe, it, expect } from "vitest";
import { fileMatches, pickFile, sftpConfigSchema } from "@/lib/feeds/sftp";

describe("sftp file matching", () => {
  const cfg = { file_pattern: "*.csv", match_keyword: "claycooley" };
  it("requires pattern and keyword", () => {
    expect(fileMatches("ClayCooley_2026-12-10.csv", cfg)).toBe(true);
    expect(fileMatches("ClayCooley_2026-12-10.xml", cfg)).toBe(false);
    expect(fileMatches("hiline.csv", cfg)).toBe(false);
  });
  it("picks the newest match when names change daily", () => {
    const files = [{ name: "claycooley-1.csv", modifiedAt: 1 }, { name: "claycooley-2.csv", modifiedAt: 5 }, { name: "other.csv", modifiedAt: 9 }];
    expect(pickFile(files, cfg)?.name).toBe("claycooley-2.csv");
  });
  it("rejects hosts with credentials or paths", () => {
    expect(sftpConfigSchema.safeParse({ host: "user:pw@h", username: "u" }).success).toBe(false);
    expect(sftpConfigSchema.parse({ host: "104.236.67.76", username: "dealersync", remote_dir: "public_html/data" }).remote_dir).toBe("/public_html/data");
  });
});
