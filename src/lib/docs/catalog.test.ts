import { describe, it, expect } from "vitest";
import { GUIDES, TOPICS, audiencesFor, visibleFor, searchTopics } from "./catalog";
describe("docs hub catalog", () => {
  it("never shows the platform admin guide to dealership owners", () => {
    expect(visibleFor(GUIDES, audiencesFor(["owner"], false)).map((g) => g.id)).not.toContain("platform");
  });
  it("shows the platform admin guide to platform admins", () => {
    expect(visibleFor(GUIDES, audiencesFor([], true)).map((g) => g.id)).toContain("platform");
  });
  it("salesperson sees salesperson and customer guides only", () => {
    expect(visibleFor(GUIDES, audiencesFor(["consultant"], false)).map((g) => g.id).sort()).toEqual(["customer", "sales"]);
  });
  it("deal desk guide is for managers only", () => {
    expect(visibleFor(GUIDES, audiencesFor(["consultant"], false)).map((g) => g.id)).not.toContain("deal");
    expect(visibleFor(GUIDES, audiencesFor(["sales_manager"], false)).map((g) => g.id)).toContain("deal");
  });
  it("inventory staff do not see manager-only topics", () => {
    const ids = visibleFor(TOPICS, audiencesFor(["inventory_staff"], false)).map((t) => t.id);
    expect(ids).toContain("print"); expect(ids).not.toContain("deals"); expect(ids).not.toContain("team");
  });
  it("shows private-file help to salespeople but keeps SFTP security manager-only", () => {
    const sales = visibleFor(TOPICS, audiencesFor(["consultant"], false)).map((t) => t.id);
    const managers = visibleFor(TOPICS, audiencesFor(["sales_manager"], false)).map((t) => t.id);
    expect(sales).toContain("private-files");
    expect(sales).not.toContain("sftp-security");
    expect(managers).toContain("sftp-security");
  });
  it("search matches keywords", () => {
    expect(searchTopics(TOPICS, "phomemo").map((t) => t.id)).toEqual(["print"]);
  });
});
