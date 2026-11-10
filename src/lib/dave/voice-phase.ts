/** Talk-to-Dave visible state, derived from live voice events (pure, tested). */
export type VoicePhase = "idle" | "connecting" | "listening" | "thinking" | "speaking";

export function nextVoicePhase(phase: VoicePhase, eventType: string): VoicePhase {
  switch (eventType) {
    case "app.closed":
      return "idle";
    case "app.connected":
      return phase === "speaking" ? phase : "listening";
    case "session.input_transcript.delta":
      return phase === "connecting" ? phase : "listening"; // shopper talking (also barge-in over Dave)
    case "app.delegation.pending":
      return phase === "connecting" ? phase : "thinking";
    case "session.output_transcript.delta":
      return phase === "connecting" ? phase : "speaking";
    case "session.output_audio.done":
    case "session.output_transcript.done":
    case "session.response.done":
      return phase === "speaking" ? "listening" : phase;
    default:
      return phase;
  }
}

/** Merge a streamed transcript delta into the running message list without creating duplicate turns. */
export function appendDelta<T extends { role: string; body: string }>(msgs: T[], role: T["role"], delta: string, max = 1000): T[] {
  if (!delta) return msgs;
  const last = msgs[msgs.length - 1];
  if (last && last.role === role) return [...msgs.slice(0, -1), { ...last, body: (last.body + delta).slice(0, max) }];
  return [...msgs, { role, body: delta.trimStart() } as T];
}
