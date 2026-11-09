export type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
export function transcription(results: ArrayLike<SpeechResult>) {
  let final = "", interim = "";
  for (let i = 0; i < results.length; i++) { const r = results[i]; if (!r) continue; if (r.isFinal) final += r[0].transcript + " "; else interim += r[0].transcript + " "; }
  return { final: final.trim(), interim: interim.trim() };
}
export function speechError(code: string) {
  return code === "not-allowed" || code === "service-not-allowed" ? "Microphone permission denied. Allow microphone access in your browser, or type instead." : code === "audio-capture" ? "No microphone available. Type instead." : code === "no-speech" ? "No speech detected. Try again or type." : "Dictation couldn't finish. Your typed text is preserved; try again or type.";
}