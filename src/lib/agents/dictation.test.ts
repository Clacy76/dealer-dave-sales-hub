import { describe, it, expect } from "vitest";
import { transcription, speechError } from "./dictation";
describe("dictation", () => {
  it("separates final and interim without repeated finals", () => { const r = [{ isFinal: true, 0: { transcript: "find vehicle" } }, { isFinal: false, 0: { transcript: "Honda" } }]; expect(transcription(r)).toEqual({ final: "find vehicle", interim: "Honda" }); expect(transcription(r).final).toBe("find vehicle"); });
  it("permission denial never pretends to listen", () => { expect(speechError("not-allowed")).toContain("permission denied"); });
  it("missing audio and service failure preserve typed fallback", () => { expect(speechError("audio-capture")).toContain("No microphone"); expect(speechError("network")).toContain("preserved"); });
});