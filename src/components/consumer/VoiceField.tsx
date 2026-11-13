import { useId } from 'react';
import { Mic, RotateCcw, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDictation } from '@/components/assistant/useDictation';
import { cn } from '@/lib/utils';

/**
 * Text field with typing always available and an optional hands-free microphone. Dictation appends to the
 * existing text, shows a clear listening state and live words, and the result stays fully editable.
 */
export function VoiceField({ label, value, onChange, multiline, placeholder, maxLength = 1000, disabled, hint }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean; placeholder?: string; maxLength?: number; disabled?: boolean; hint?: string }) {
  const id = useId(); const mic = useDictation(t => onChange(t.slice(0, maxLength)), { autoStopMs: 2500 });
  const live = mic.listening || mic.starting;
  const cls = cn('w-full rounded-lg border border-input bg-background px-3 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50', multiline ? 'min-h-24 py-2.5' : 'h-12', live && 'diq-mic-live');
  return <div className="space-y-1.5">
    <label htmlFor={id} className="text-sm font-semibold">{label}</label>
    <div className="flex items-start gap-2">
      {multiline ? <textarea id={id} className={cls} value={value} maxLength={maxLength} placeholder={placeholder} disabled={disabled} onChange={e => onChange(e.target.value)} aria-describedby={`${id}-s`} />
        : <input id={id} className={cls} value={value} maxLength={maxLength} placeholder={placeholder} disabled={disabled} onChange={e => onChange(e.target.value)} aria-describedby={`${id}-s`} />}
      {mic.supported && !disabled && <Button type="button" size="icon" variant={live ? 'destructive' : 'outline'} className="min-h-12 min-w-12 shrink-0 rounded-lg" aria-pressed={live} aria-label={live ? `Stop dictating ${label}` : `Speak ${label}`} onClick={() => live ? mic.stop() : mic.start(value)}>{live ? <Square /> : <Mic />}</Button>}
    </div>
    <div id={`${id}-s`} aria-live="polite" className="min-h-0 text-xs">
      {live ? <p className="flex items-center gap-2 text-foreground"><span className="diq-pulse size-2 rounded-full bg-destructive" aria-hidden />{mic.starting ? 'Starting microphone…' : 'Listening — speak naturally. Stops when you pause.'}{mic.interim && <span className="truncate text-muted-foreground">“{mic.interim}”</span>}<button type="button" className="ml-auto inline-flex items-center gap-1 underline" onClick={mic.cancel}><X className="size-3" />Discard</button></p>
        : mic.error ? <p className="flex items-center gap-2 text-destructive">{mic.error}<button type="button" className="inline-flex items-center gap-1 underline" onClick={() => mic.start(value)}><RotateCcw className="size-3" />Try again</button></p>
        : hint ? <p className="text-muted-foreground">{hint}</p> : null}
    </div>
  </div>;
}
