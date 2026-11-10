import { useEffect, useRef, useState } from "react";
import { speechChunks, type DaveVoiceSettings } from "@/lib/dave/dave-voice";

type Synth = (text: string) => Promise<{ ok: true; audio: string; mime: string } | { ok: false }>;
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

/** Plays Dave's replies with the premium neural voice, chunked for fast first audio; falls back to the browser voice. stop() supports barge-in. */
export function useDaveSpeaker(settings: DaveVoiceSettings, lang: "en" | "es") {
  const audio = useRef<HTMLAudioElement | null>(null), gen = useRef(0);
  const [speaking, setSpeaking] = useState(false), [mode, setMode] = useState<"premium" | "browser" | "none">("none");
  useEffect(() => () => { gen.current++; audio.current?.pause(); if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);

  /** Call inside a tap handler so mobile browsers allow later playback. */
  function unlock() { if (!audio.current) audio.current = new Audio(); const a = audio.current; a.src = SILENT; a.play().catch(() => {}); }
  function stop() { gen.current++; audio.current?.pause(); if ("speechSynthesis" in window) window.speechSynthesis.cancel(); setSpeaking(false); }

  function browserSay(text: string, id: number): Promise<void> {
    return new Promise((done) => {
      if (!("speechSynthesis" in window) || id !== gen.current) return done();
      const u = new SpeechSynthesisUtterance(text); u.lang = lang === "es" ? "es-US" : "en-US"; u.rate = settings.speed;
      const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
      u.voice = voices.find((v) => /natural|neural|enhanced|premium/i.test(v.name)) ?? voices.find((v) => /google/i.test(v.name)) ?? voices[0] ?? null;
      u.onend = u.onerror = () => done(); setMode("browser"); window.speechSynthesis.speak(u);
    });
  }
  function play(src: string, id: number): Promise<boolean> {
    return new Promise((done) => {
      if (id !== gen.current) return done(false);
      if (!audio.current) audio.current = new Audio();
      const a = audio.current; a.src = src; a.playbackRate = settings.speed; a.preservesPitch = true;
      a.onended = () => done(true); a.onerror = () => done(false);
      a.play().catch(() => done(false));
    });
  }
  async function speak(text: string, synth: Synth, onDone?: () => void) {
    stop(); const id = ++gen.current; setSpeaking(true);
    const chunks = speechChunks(text);
    const jobs = chunks.map(() => null as null | ReturnType<Synth>);
    const fetchAt = (i: number) => { if (i < chunks.length && !jobs[i]) jobs[i] = synth(chunks[i]!).catch(() => ({ ok: false as const })); return jobs[i]; };
    fetchAt(0); fetchAt(1);
    for (let i = 0; i < chunks.length; i++) {
      if (id !== gen.current) return;
      const r = await fetchAt(i)!; fetchAt(i + 1); fetchAt(i + 2);
      if (id !== gen.current) return;
      if (r.ok) { setMode("premium"); const ok = await play(`data:${r.mime};base64,${r.audio}`, id); if (!ok && id === gen.current) await browserSay(chunks[i]!, id); }
      else await browserSay(chunks[i]!, id);
    }
    if (id === gen.current) { setSpeaking(false); onDone?.(); }
  }
  return { speak, stop, unlock, speaking, mode };
}
