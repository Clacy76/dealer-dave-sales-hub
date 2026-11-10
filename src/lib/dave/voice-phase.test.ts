import { describe, expect, it } from "vitest";
import { appendDelta, nextVoicePhase, type VoicePhase } from "./voice-phase";

const run = (events: string[], start: VoicePhase = "connecting") => events.reduce(nextVoicePhase, start);

describe("Talk to Dave turn sequence", () => {
  it("connects then listens without any tap", () => expect(run(["app.connected"])).toBe("listening"));
  it("goes listening → thinking → speaking → listening for one turn", () => {
    expect(run(["app.connected", "session.input_transcript.delta", "app.delegation.pending"])).toBe("thinking");
    expect(run(["app.connected", "session.input_transcript.delta", "app.delegation.pending", "session.output_transcript.delta"])).toBe("speaking");
    expect(run(["app.connected", "session.input_transcript.delta", "app.delegation.pending", "session.output_transcript.delta", "session.output_audio.done"])).toBe("listening");
  });
  it("barge-in: shopper speech while Dave speaks returns to listening", () => expect(run(["app.connected", "session.output_transcript.delta", "session.input_transcript.delta"])).toBe("listening"));
  it("end call returns to idle", () => expect(run(["app.connected", "session.output_transcript.delta", "app.closed"])).toBe("idle"));
  it("streamed deltas join one turn, a new speaker starts a new turn", () => {
    let m: { role: "dave" | "customer"; body: string }[] = [];
    m = appendDelta(m, "customer", "How many ");
    m = appendDelta(m, "customer", "miles?");
    m = appendDelta(m, "dave", "45,370 miles.");
    m = appendDelta(m, "customer", "Thanks");
    expect(m).toEqual([{ role: "customer", body: "How many miles?" }, { role: "dave", body: "45,370 miles." }, { role: "customer", body: "Thanks" }]);
  });
});
