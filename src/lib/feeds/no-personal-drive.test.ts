// @vitest-environment node
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
describe("owner prohibition of personal Drive inventory access", () => {
  it("removes the runtime reader, server functions and scheduled callback", () => {
    for (const path of ["src/lib/feeds/drive.server.ts", "src/lib/feeds/drive.functions.ts", "src/routes/api/public/jobs/drive-feed-sync.ts", "src/components/feeds/DriveFeedSetup.tsx"])
      expect(existsSync(resolve(root, path))).toBe(false);
  });
  it("has no Drive credential reads or API calls in feed runtime code", () => {
    const files = readdirSync(resolve(root, "src/lib/feeds")).filter(n => n.endsWith(".ts") && !n.endsWith(".test.ts"));
    for (const file of files) {
      const source = readFileSync(resolve(root, "src/lib/feeds", file), "utf8");
      expect(source).not.toMatch(/GOOGLE_DRIVE_API_KEY|connector-gateway\.lovable\.dev\/google_drive|readDriveCsv|drive\.functions|from ["']\.\/drive["']/);
    }
  });
});