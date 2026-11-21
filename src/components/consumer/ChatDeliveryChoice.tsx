import { useEffect, useId, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { completionEmailPreference } from '@/lib/consumer/chat-completion';

/** Device-only draft; never treated by a server as a saved completion or marketing consent. */
export function ChatDeliveryChoice({ scope, draftScope }: { scope: string; draftScope?: string }) {
  const id = useId(), [enabled, setEnabled] = useState(completionEmailPreference(null));
  const key = `dealeriq.chat-completion-choice:${scope}`;
  const draftKey = draftScope ? `dealeriq.chat-completion-draft:${draftScope}` : null;
  useEffect(() => { try { const saved = localStorage.getItem(key) ?? (draftKey ? localStorage.getItem(draftKey) : null); setEnabled(completionEmailPreference(saved)); } catch { setEnabled(completionEmailPreference(null)); } }, [key, draftKey]);
  function change(value: boolean) { setEnabled(value); try { localStorage.setItem(key, String(value)); if (draftKey) localStorage.setItem(draftKey, String(value)); } catch { /* optional device preference */ } }
  return <div className="mt-5 border-t border-border pt-4">
    <label htmlFor={id} className="flex items-start gap-3 text-sm font-medium leading-relaxed"><Checkbox id={id} checked={enabled} onCheckedChange={value => change(value === true)} className="mt-1" />Email when I finish — once available</label>
    <p role="status" className="mt-2 text-xs leading-relaxed text-muted-foreground">Not active yet. Optional preference saved on this device; verified email only, completed chats only, never marketing.</p>
  </div>;
}