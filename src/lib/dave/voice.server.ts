/** Voice adapter. Preview/playback is only available when ELEVENLABS_API_KEY is configured; otherwise everything reports "not connected". */
export const APPROVED_VOICES = [
  { id: "CwhRBWXzGAHq8TQ4Fs17", name: "Roger (warm, male)" },
  { id: "EXAVITQu4vr4xnSDxMaL", name: "Sarah (friendly, female)" },
  { id: "JBFqnCBsd6RMkjVDRZzb", name: "George (calm, male)" },
  { id: "pFZP5JQG7iQjIQuC4Bku", name: "Lily (bright, female)" },
];
export const voiceConfigured = () => !!process.env["ELEVENLABS_API_KEY"];
export async function synthesize(voiceId: string, text: string): Promise<string> {
  if (!voiceConfigured()) throw new Error("Voice service not connected.");
  if (!APPROVED_VOICES.some((v) => v.id === voiceId)) throw new Error("Voice not approved.");
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: "POST", headers: { "xi-api-key": process.env["ELEVENLABS_API_KEY"]!, "Content-Type": "application/json" },
    body: JSON.stringify({ text: text.slice(0, 500), model_id: "eleven_multilingual_v2" }),
  });
  if (!r.ok) throw new Error(`Voice service error ${r.status}`);
  const buf = new Uint8Array(await r.arrayBuffer()); let bin = ""; for (const b of buf) bin += String.fromCharCode(b);
  return btoa(bin);
}
