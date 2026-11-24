import type { PublicChatLanguage } from '@/lib/dave/public-chat-language';
import { useChatLanguages } from '@/lib/dave/website-chat-i18n';

/** Visible English | Español switch for the website chat. */
export function WebsiteLanguageToggle({ lang, onChange, label, disabled = false }: { lang: PublicChatLanguage; onChange: (l: PublicChatLanguage) => void; label: string; disabled?: boolean }) {
  const languages = useChatLanguages();
  if (languages.length < 2) return null;
  return <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-md border border-border bg-card text-sm font-semibold">
    {(['en', 'es'] as const).map(l => <button key={l} type="button" lang={l} aria-pressed={lang === l} disabled={disabled} onClick={() => { if (l !== lang) onChange(l); }}
      className={`min-h-10 px-3 focus-visible:outline-2 focus-visible:outline-ring ${lang === l ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted'}`}>{l === 'en' ? 'English' : 'Español'}</button>)}
  </div>;
}
