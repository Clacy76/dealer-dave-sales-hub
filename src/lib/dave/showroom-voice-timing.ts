/** Browser-local durations only: never retain transcript, VIN, token, or identity. */
export function createShowroomVoiceTiming(now: () => number, measure: (name: string, start: number, end: number) => void) {
 let click: number | null = null;
 let turn: number | null = null;
 return {
  start() { click = now(); turn = null; },
  ready() { if (click === null) return; measure('hiline.voice.click-to-listening', click, now()); click = null; },
  recognitionEnded() { turn = now(); },
  playbackStarted() { if (turn === null) return; measure('hiline.voice.recognition-end-to-playback', turn, now()); turn = null; },
  clear() { click = null; turn = null; },
 };
}