import { useEffect, useId, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { completionEmailPreference, COMPLETION_EMAIL_PENDING } from '@/lib/consumer/chat-completion';

/** Device-only draft; never treated by a server as a saved completion or marketing consent. */
export function ChatDeliveryChoice({ scope, draftScope }: { scope: string; draftScope?: string }) {
  const id = useId(), [enabled, setEnabled] = useState(completionEmailPreference(null));
  const key = `dealeriq.chat-completion-choice:${scope}`;
  const draftKey = draftScope ? `dealeriq.chat-completion-draft:${draftScope}` : null;
  useEffect(() => { try { const saved = localStorage.getItem(key) ?? (draftKey ? localStorage.getItem(draftKey) : null); setEnabled(completionEmailPreference(saved)); } catch { setEnabled(completionEmailPreference(null)); } }, [key, draftKey]);
  function change(value: boolean) { setEnabled(value); try { localStorage.setItem(key, String(value)); if (draftKey) localStorage.setItem(draftKey, String(value)); } catch { /* optional device preference */ } }
  return <div className="mt-5 border-t border-border pt-4">
    <label htmlFor={id} className="flex items-start gap-3 text-sm font-medium leading-relaxed"><Checkbox id={id} checked={enabled} onCheckedChange={value => change(value === true)} className="mt-1" />Email me a private conversation link when I finish</label>
    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Optional · verified email only · after a completed conversation, not every message. No marketing or dealership contact request.</p>
    <p role="status" className="mt-2 text-xs leading-relaxed text-muted-foreground">{COMPLETION_EMAIL_PENDING}</p>
  </div>;
}