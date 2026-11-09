import { describe, it, expect } from "vitest";
import { readPrefs, isOpen, prefsKey } from "./panel-prefs";
describe("dashboard panel preferences", () => {
  it("keeps a collapsed panel collapsed after reload", () => expect(isOpen(readPrefs('{"leads":false}'), "leads", true)).toBe(false));
  it("urgent handoffs stay open even if the user collapsed them", () => expect(isOpen({ handoffs: false }, "handoffs", true, true)).toBe(true));
  it("ignores corrupted saved data", () => expect(readPrefs("not json")).toEqual({}));
  it("preferences are stored per user", () => expect(prefsKey("a")).not.toBe(prefsKey("b")));
});
