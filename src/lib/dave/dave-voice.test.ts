import { describe, expect, it } from "vitest";
import { speechChunks, DEFAULT_DAVE_VOICE } from "./dave-voice";
describe("Dave voice", () => {
  it("defaults to an upbeat male voice", () => expect(DEFAULT_DAVE_VOICE.voice).toBe("Puck"));
  it("plays the first sentence on its own when the reply is long", () => {
    const c = speechChunks("It has 45,370 miles. It's the plug-in hybrid with all-wheel drive, a panoramic roof, heated seats and the premium sound package. Want to set up a test drive?");
    expect(c[0]).toBe("It has 45,370 miles.");
    expect(c.length).toBeGreaterThan(1);
  });
  it("keeps Spanish punctuation", () => expect(speechChunks("¡Hola! ¿Quiere una prueba de manejo?").join(" ")).toContain("¿Quiere"));
});
