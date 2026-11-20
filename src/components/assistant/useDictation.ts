import { useEffect, useRef, useState } from "react";
import { speechError, transcription, type SpeechResult } from "@/lib/agents/dictation";
type Recognition = { continuous: boolean; interimResults: boolean; lang: string; onstart: (() => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null; onresult: ((e: { results: ArrayLike<SpeechResult> }) => void) | null; start: () => void; stop: () => void; abort: () => void };
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
export type DictationOptions = { /** Hands-free: stop after this much silence once speech was heard. */ autoStopMs?: number; /** Called with the full text when listening ends naturally (not cancelled). */ onFinal?: (text: string) => void; onReady?: () => void };
export function useDictation(setText: (s: string) => void, options: DictationOptions = {}) {
  const opts = useRef(options); opts.current = options; const latest = useRef(""), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [supported, setSupported] = useState(false), [listening, setListening] = useState(false), [starting, setStarting] = useState(false), [interim, setInterim] = useState(""), [error, setError] = useState("");
  const ref = useRef<Recognition | null>(null), base = useRef(""), cancelled = useRef(false);
  useEffect(() => { const w = window as SpeechWindow; setSupported(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition)); return () => { cancelled.current = true; const r = ref.current; if (r) { r.onend = null; r.onresult = null; r.onerror = null; r.onstart = null; r.abort(); } }; }, []);
  function start(text: string, lang?: string) {
    if (ref.current) return;
    const w = window as SpeechWindow, C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!C) { setError("Dictation isn't supported in this browser. Type instead."); return; }
    const r = new C(); ref.current = r; base.current = text; cancelled.current = false; setStarting(true); setError(""); setInterim("");
    r.continuous = true; r.interimResults = true; r.lang = lang || document.documentElement.lang || "en-US";
    r.onstart = () => { if (cancelled.current) { r.abort(); return; } setStarting(false); setListening(true); opts.current.onReady?.(); };
    r.onresult = e => { if (cancelled.current) return; const t = transcription(e.results); latest.current = [base.current, t.final].filter(Boolean).join(" ").slice(0, 2000); setText(latest.current); setInterim(t.interim);
      if (opts.current.autoStopMs) { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => r.stop(), opts.current.autoStopMs); } };
    r.onerror = e => { if (!cancelled.current) setError(speechError(e.error)); setStarting(false); setListening(false); };
    r.onend = () => { if (timer.current) clearTimeout(timer.current); const done = !cancelled.current && latest.current.trim() && latest.current.trim() !== base.current.trim(); ref.current = null; setStarting(false); setListening(false); setInterim(""); if (done) opts.current.onFinal?.(latest.current); };
    try { latest.current = text; r.start(); } catch { ref.current = null; setStarting(false); setError("Microphone couldn't start. Type instead."); }
  }
  function cancel() { cancelled.current = true; setText(base.current); ref.current?.abort(); setStarting(false); setListening(false); setInterim(""); }
  return { supported, listening, starting, interim, error, start, stop: () => ref.current?.stop(), cancel };
}