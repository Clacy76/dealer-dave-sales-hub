import { useCallback, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ShoppingPanel } from './ShoppingPanel';
import { WebsiteLanguageToggle } from './WebsiteLanguageToggle';
import { CardShopperGate } from './CardShopperGate';
import { CHAT_COPY, useWebsiteChatLanguage } from '@/lib/dave/website-chat-i18n';
import { shopperGreeting } from '@/lib/consumer/qr-welcome';
import { cardShoppingTurn } from '@/lib/dave/shopping.functions';
import { entryOpening, shoppingFiltersFromMessage, emptyShoppingFilters, redactCreditScore, type ShoppingVehicle } from '@/lib/dave/shopping';

export function CardShoppingChat({ token, dealer, salesperson, onTranscript }: {
  token: string;
  dealer: string;
  salesperson: string;
  onTranscript: (text: string) => void;
}) {
  const turn = useServerFn(cardShoppingTurn);
  const [lang, setLang] = useWebsiteChatLanguage(true);
  const T = CHAT_COPY[lang];
  const [started, setStarted] = useState(false);
  const [messages, setMessages] = useState<{ role: 'dave' | 'customer'; body: string }[]>([]);
  const [text, setText] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const startChat = useCallback(() => {
    setStarted(true);
    setMessages(current => current.length ? current : [{
      role: 'dave',
      body: lang === 'es' ? shopperGreeting({ dealer, salesperson }, 'es') : entryOpening('card', dealer, undefined, salesperson),
    }]);
  }, [dealer, lang, salesperson]);

  async function send(message = text, tokenSelection = selected) {
    if (!message.trim() || busy) return;
    setBusy(true);
    setErr('');
    try {
      const filters = messages.filter(m => m.role === 'customer').reduce((f, m) => shoppingFiltersFromMessage(m.body, f), emptyShoppingFilters);
      const r = await turn({ data: { token, selected: tokenSelection, message, history: messages.slice(-16), filters: shoppingFiltersFromMessage(message, filters), language: lang } });
      const next = [...messages, { role: 'customer' as const, body: r.message }, { role: 'dave' as const, body: r.reply }];
      setMessages(next);
      setSelected(tokenSelection);
      setText('');
      onTranscript(next.map(m => `${m.role}: ${redactCreditScore(m.body)}`).join('\n').slice(-850));
    } catch (e) {
      setErr(e instanceof Error ? e.message : T.cardErr);
    } finally {
      setBusy(false);
    }
  }

  function choose(v: ShoppingVehicle) {
    void send(T.talkAbout(v.title), v.token);
  }

  return <section lang={lang} className="mx-auto mt-6 max-w-3xl space-y-3 border-t pt-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">{T.cardTitle(salesperson)}</h2>
      <WebsiteLanguageToggle lang={lang} onChange={setLang} label={T.languageLabel} disabled={busy} />
    </div>
    <CardShopperGate key={token} token={token} dealer={dealer} salesperson={salesperson} lang={lang} onReady={startChat}>
      {started ? <>
        <div aria-live="polite" className="max-h-80 space-y-2 overflow-y-auto">
          {messages.map((m, i) => <p key={i} className="rounded-md bg-card p-3 text-sm"><b>{m.role === 'dave' ? 'D.A.I.V.E.' : T.you}: </b>{m.body}</p>)}
        </div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
          <Input aria-label={T.message('D.A.I.V.E.')} maxLength={1000} value={text} onChange={e => setText(e.target.value)} />
          <Button type="submit" size="icon" aria-label={T.send} disabled={busy || !text.trim()}><Send className="size-4" /></Button>
        </form>
        <ShoppingPanel entry={{ kind: 'card', access: token }} activeToken={selected} onSelect={choose} disabled={busy} />
        <p className="text-xs text-muted-foreground">{T.cardNote(salesperson)}{T.cardNoVoice && ` ${T.cardNoVoice}`}</p>
      </> : null}
    </CardShopperGate>
    {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
  </section>;
}
