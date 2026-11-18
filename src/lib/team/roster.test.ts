import { describe, it, expect, vi } from "vitest";
import { commitRoster, parseRosterLines, pdfLines, rosterIssues, rosterRowSchema, type RosterAdapter } from "./roster";

const titles = ["Sales", "F&I", "General Sales Manager", "Sales Manager", "F&I Director", "Porter"];
const fixture = ["SYNTHETIC Test Motors", "November 18, 2026", "Name | Role | Email | Phone", ...Array.from({ length: 18 }, (_, i) => `Test Employee ${i + 1} | ${titles[i % titles.length]} | Employee${i + 1}@EXAMPLE.TEST | 214-555-${String(1000 + i)}`)];
const row = parseRosterLines(fixture)[0];
if (!row) throw new Error("Missing fixture");

describe("roster text extraction", () => {
  it("extracts all 18 multiword names/titles without using title as permission", () => {
    const rows = parseRosterLines(fixture);
    expect(rows).toHaveLength(18);
    expect(rows[2]).toMatchObject({ full_name: "Test Employee 3", job_title: "General Sales Manager", email: "employee3@example.test", phone: "214-555-1002", role: "consultant" });
    expect(rows[4]?.job_title).toBe("F&I Director");
    expect(rows.every(r => r.role === "consultant")).toBe(true);
  });
  it("normalizes mixed-case email and whitespace", () => {
    expect(rosterRowSchema.parse({ ...row, email: "  STAFF@Example.Test " }).email).toBe("staff@example.test");
  });
  it("uses actual PDF column positions for multiword fields", () => {
    const words = ["Name", "Role", "Email", "Phone"].map((str, i) => ({ str, x: [30, 170, 320, 480][i] ?? 0, y: 700 }));
    words.push(...[{ str: "Test Multi Word", x: 30, y: 680 }, { str: "F&I Director", x: 170, y: 680 }, { str: "Mixed@EXAMPLE.TEST", x: 320, y: 680 }, { str: "214-555-1000", x: 480, y: 680 }]);
    expect(parseRosterLines(pdfLines(words))[0]).toMatchObject({ full_name: "Test Multi Word", job_title: "F&I Director", email: "mixed@example.test" });
  });
  it("reports invalid name/email/phone and duplicate file rows", () => {
    const issues = rosterIssues([row, { ...row, email: row.email.toUpperCase() }, { ...row, full_name: "", email: "not-email", phone: "123" }]);
    expect(issues[0]).toEqual([]);
    expect(issues[1]).toContain("Duplicate email in this file");
    expect(issues[2]).toHaveLength(3);
  });
  it("rejects owner and preserves explicitly selected eligible permissions", () => {
    expect(rosterRowSchema.safeParse({ ...row, role: "owner" }).success).toBe(false);
    expect(rosterRowSchema.parse({ ...row, role: "sales_manager" }).role).toBe("sales_manager");
  });
});

function adapter() {
  const entry = { id: "entry-1", status: "draft", role: "consultant", invitation_id: null as string | null, imported: true };
  const a: RosterAdapter = {
    save: vi.fn(async () => ({ ...entry })), details: vi.fn(async () => {}),
    invite: vi.fn(async () => { entry.status = "invited"; entry.invitation_id = "invite-1"; return "invite-1"; }),
    email: vi.fn(async () => ({ ok: true })),
  };
  return { a, entry };
}
describe("roster retry and duplicate outcomes", () => {
  it("saves roster only by default without invitations or email", async () => {
    const { a } = adapter();
    await commitRoster([row], false, false, a);
    expect(a.invite).not.toHaveBeenCalled(); expect(a.email).not.toHaveBeenCalled();
  });
  it("reupload/retry does not create or resend a pending invitation", async () => {
    const { a } = adapter();
    await commitRoster([row], true, true, a);
    await commitRoster([row], true, true, a);
    expect(a.invite).toHaveBeenCalledTimes(1); expect(a.email).toHaveBeenCalledTimes(1);
  });
  it("skips existing membership/pending invite with a row-level outcome", async () => {
    const { a } = adapter(); a.save = vi.fn(async () => null);
    const result = await commitRoster([row], true, true, a);
    expect(result[0]?.status).toBe("Already a member or pending invitation"); expect(a.invite).not.toHaveBeenCalled();
  });
  it("does not elevate an existing roster entry on retry", async () => {
    const { a } = adapter();
    const result = await commitRoster([{ ...row, role: "sales_manager" }], true, true, a);
    expect(result[0]?.issue).toContain("existing access was not changed"); expect(a.invite).not.toHaveBeenCalled();
  });
  it("creates links without sending when send option is unchecked", async () => {
    const { a } = adapter(); await commitRoster([row], true, false, a);
    expect(a.invite).toHaveBeenCalledTimes(1); expect(a.email).not.toHaveBeenCalled();
  });
  it("reports one failed row without losing successful outcomes", async () => {
    const { a } = adapter(); a.save = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ id: "entry-2", role: "consultant", status: "draft", invitation_id: null, imported: true });
    const result = await commitRoster([row, { ...row, email: "second@example.test" }], false, false, a);
    expect(result.map(r => r.status)).toEqual(["Needs retry", "Roster saved · no access granted"]);
  });
  it("deduplicates normalized email within a confirmation", async () => {
    const { a } = adapter(); const result = await commitRoster([row, { ...row, email: row.email.toUpperCase() }], true, false, a);
    expect(a.save).toHaveBeenCalledTimes(1); expect(result[1]?.issue).toBe("Duplicate email in this file");
  });
});