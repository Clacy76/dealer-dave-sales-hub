import { describe, it, expect } from "vitest";
import { avatarProblem } from "./avatar";
describe("profile photo validation", () => {
  it("accepts a 1 MB JPG", () => expect(avatarProblem({ type: "image/jpeg", size: 1_000_000 })).toBeNull());
  it("rejects files over 2 MB", () => expect(avatarProblem({ type: "image/png", size: 2 * 1024 * 1024 + 1 })).toMatch(/2 MB/));
  it("rejects non-images such as PDF or SVG", () => { expect(avatarProblem({ type: "application/pdf", size: 10 })).toMatch(/JPG/); expect(avatarProblem({ type: "image/svg+xml", size: 10 })).toMatch(/JPG/); });
});
