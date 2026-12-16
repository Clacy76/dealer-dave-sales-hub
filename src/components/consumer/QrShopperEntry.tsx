import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, Car, Check, ChevronDown, Mail, MessageSquare, Repeat, ShieldCheck, Sparkles } from 'lucide-react';
import { loadQrIntent, saveQrIntent, withQrIntent, type QrIntent } from '@/lib/consumer/qr-intent';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BrandLogo } from '@/components/BrandLogo';
import { PolicyLinks } from '@/components/legal/PolicyLinks';
import { qrShopperIdentity } from '@/lib/consumer/qr-entry.functions';
import { qrEntryPath, type QrEntry } from '@/lib/consumer/qr-entry';
import { TakeDaveBar } from './TakeDaveBar';
import { ChatDeliveryChoice } from './ChatDeliveryChoice';
import { hiLineContactSchema, isHiLineWebsite, type HiLineContact } from '@/lib/consumer/hiline-intake';
import { rememberQrReturn } from '@/lib/consumer/qr-return';
import { ENTRY_COPY, useWebsiteChatLanguage } from '@/lib/dave/website-chat-i18n';
import { WebsiteLanguageToggle } from '@/components/dave/WebsiteLanguageToggle';

/** Mounts no chat, prompt, inventory session or microphone until identity AND DB readiness are verified. */
export function QrShopperEntry({ entry, dealer, vehicle, photo, returnSite, children, websiteChat }: { entry: QrEntry; dealer: string; vehicle: string; photo?: string; returnSite?: { label: string; url: string }; children?: ReactNode; websiteChat?: (contact: HiLineContact) => ReactNode }) {
  const { user, loading } = useAuth();
  const website = isHiLineWebsite(entry);
  const [lang, setLang] = useWebsiteChatLanguage(true);
  const T = ENTRY_COPY[lang];
  const [phone, setPhone] = useState(''), [consent, setConsent] = useState(false), [accepted, setAccepted] = useState<HiLineContact | null>(null);
  const check = useServerFn(qrShopperIdentity);
  const identity = useQuery({ queryKey: ['qr-verified-identity', user?.id, entry.kind, entry.token, entry.source], queryFn: () => check({ data: { kind: entry.kind, token: entry.token, ...(entry.source ? {source:entry.source} : {}) } }), enabled: !loading && !!user, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [code, setCode] = useState('');
  const path = qrEntryPath(entry);
  const [intent, setIntent] = useState<QrIntent | null>(null), verifyCard = useRef<HTMLElement | null>(null);
  useEffect(() => { setIntent(loadQrIntent(entry.token)); }, [entry.token]);
  function chooseTrade() { const next = intent === 'trade' ? null : 'trade'; setIntent(next); saveQrIntent(entry.token, next); if (next) verifyCard.current?.scrollIntoView({ block: 'nearest' }); }
  useEffect(() => { rememberQrReturn(entry, dealer, vehicle); }, [path, dealer, vehicle]);
  useEffect(() => {
    const metadataName: unknown = user?.user_metadata?.['full_name'];
    let saved = '';
    try { saved = sessionStorage.getItem(`dealeriq.qr-name:${entry.token}`) ?? ''; } catch { /* optional device continuity */ }
    setName(typeof metadataName === 'string' ? metadataName.slice(0, 80) : saved.slice(0, 80));
    setEmail(user?.email ?? ''); setSent(false); setError('');
  }, [user?.id, entry.token]);
  async function verify(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (!name.trim()) throw new Error(T.errName);
      if (website) setAccepted(hiLineContactSchema.parse({name, phone, consent}));
      if (user && identity.data?.id === user.id) return;
      try { sessionStorage.setItem(`dealeriq.qr-name:${entry.token}`, name.trim()); } catch { /* optional continuity */ }
      const { error: authError } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}${withQrIntent(path, intent)}`, data: { full_name: name.trim() } } });
      if (authError) throw new Error(T.errSend);
      setSent(true);
    } catch (reason) { setError(reason instanceof Error ? (reason.name === 'ZodError' ? T.errContact : reason.message) : T.errGeneric); }
    finally { setBusy(false); }
  }
  /** Same-window verification: works inside the dealer website frame, no new tab or cross-site storage hand-off. */
  async function confirmCode(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const token = code.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(token)) throw new Error(T.errCodeFormat);
      const { error: authError } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
      if (authError) throw new Error(T.errCode);
      setCode('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : T.errVerify); }
    finally { setBusy(false); }
  }
  const contact = identity.data?.websiteContact ?? accepted;
  if (user && identity.data?.id === user.id && identity.data.ready && name.trim() && (!website || contact)) return <div key={`${user.id}:${entry.kind}:${entry.token}`}><div className="mx-auto max-w-xl px-4"><ChatDeliveryChoice scope={`${user.id}:${entry.kind}:${entry.token}`} draftScope={`${entry.kind}:${entry.token}`} /></div>{website && contact && websiteChat ? websiteChat(contact) : children}</div>;
  const isVehicle = entry.kind === 'vehicle' || !!entry.selected;
  const tradeAction = entry.kind === 'sign' && !entry.selected && entry.source !== 'website';
  return <main lang={lang} className="qr-welcome min-h-screen text-foreground">
    {<div className="mx-auto flex max-w-6xl justify-end px-5 pt-3 sm:px-8"><WebsiteLanguageToggle lang={lang} onChange={setLang} label={T.languageLabel} /></div>}
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8 sm:py-6">
        <p className="min-w-0 font-display text-lg font-bold leading-tight break-words sm:text-2xl">{dealer}</p>
        <div className="shrink-0"><p className="mb-1 text-right text-[11px] text-muted-foreground">Powered by DealerIQ</p><BrandLogo className="h-auto w-28 sm:w-40" /></div>
      </div>
    </header>
    <div className="mx-auto grid max-w-6xl gap-6 px-5 py-5 sm:px-8 sm:py-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start lg:gap-12">
      <section className="min-w-0" aria-label={isVehicle ? 'Your scanned vehicle' : 'Dealership welcome'}>
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase"><Sparkles className="size-4 text-primary" />{isVehicle ? T.vehicleKicker : T.showroomKicker}</p>
        <h1 className="font-display text-2xl font-bold leading-tight break-words sm:text-3xl">{isVehicle ? vehicle : T.welcome(dealer)}</h1>
        {isVehicle && <p className="mt-2 text-sm text-muted-foreground">{T.welcome(dealer)}</p>}
        {isVehicle && <WelcomePhoto key={photo ?? entry.token} photo={photo} vehicle={vehicle} />}
        <div className={isVehicle ? 'mt-4 hidden lg:block' : 'mt-5'}>
          <h2 className="font-display text-xl font-bold sm:text-2xl">{T.meet}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{T.meetSub}</p>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">{isVehicle ? T.vehicleIntro : T.showroomIntro}</p>
        </div>
        {tradeAction && <p className="mt-4 text-sm font-semibold">{T.tradePrompt}</p>}
        <ul aria-label={T.topics} className={`${tradeAction ? 'mt-2' : 'mt-4'} flex flex-wrap items-center gap-2 text-xs`}>
          <li className="qr-welcome-chip"><MessageSquare className="size-3.5" />{T.chipQuestions}</li>
          <li className="qr-welcome-chip"><Car className="size-3.5" />{T.chipWalk}</li>
          <li className="qr-welcome-chip"><Sparkles className="size-3.5" />{T.chipCompare}</li>
          {tradeAction && <li><button type="button" aria-pressed={intent === 'trade'} onClick={chooseTrade} className={`qr-welcome-chip min-h-11 cursor-pointer px-3 font-semibold focus-visible:outline-2 focus-visible:outline-ring ${intent === 'trade' ? 'border-primary bg-primary text-primary-foreground' : 'border-primary text-foreground'}`}>{intent === 'trade' ? <Check className="size-3.5" /> : <Repeat className="size-3.5" />}{T.chipTrade}</button></li>}
        </ul>
        <p className="mt-3 hidden text-xs leading-relaxed text-muted-foreground lg:block">{T.testDrive}</p>
      </section>
      <section ref={verifyCard} className="qr-welcome-status min-w-0 scroll-mt-3 rounded-lg border border-border bg-card p-5 sm:p-7" aria-label={T.verifyRegion}>
        {loading || (user && identity.isPending) ? <div role="status" className="py-5"><ShieldCheck className="mb-4 size-7 text-primary" /><h2 className="font-display text-xl font-bold">{T.checking}</h2></div> : user && identity.data && (!website || !identity.data.ready) ? <div>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-primary"><ShieldCheck className="size-5 shrink-0" />Email verified</p>
          <h2 className="font-display text-2xl font-bold">You’re verified.</h2>
          <p role="status" className="mt-2 text-sm leading-relaxed text-muted-foreground">{identity.data.ready ? 'Your email is verified. Add your name to continue to the vehicle chat.' : 'Your email stays verified. Secure chat setup is pending; no conversation has started here.'}</p>
          {!identity.data.ready && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">An isolated test environment is needed to validate account-linked chat before it can be enabled.</p>}
          {!name.trim() && <label className="mt-4 block text-sm font-medium">Name<Input autoComplete="name" maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>}
          <Button asChild className="mt-5 min-h-12 w-full"><Link to="/my-chats" search={{ returnTo: path }}><MessageSquare />My Chats<ArrowRight /></Link></Button>
          <p className="mt-2 text-xs text-muted-foreground">View conversations already linked to your account.</p>
          {returnSite && <Button asChild variant="outline" className="mt-3 min-h-12 w-full"><a href={returnSite.url} target="_top" rel="noopener">Back to {returnSite.label} website</a></Button>}
        </div> : <div>
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-primary"><ShieldCheck className="size-4" />{T.privateLink}</p>
          <h2 className="font-display text-2xl font-bold">{T.heading}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{T.verifyFirst}</p>
          {tradeAction && intent === 'trade' && <p role="status" className="mt-3 flex items-center gap-2 text-sm font-semibold text-primary"><Repeat className="size-4 shrink-0" />{T.tradeChosen}</p>}
          <form onSubmit={verify} className="mt-5 space-y-4">
            <label className="block text-sm font-medium">{T.name}<Input className="mt-1.5 h-11" autoComplete="name" required maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
            <label className="block text-sm font-medium">{T.email}<Input className="mt-1.5 h-11" type="email" autoComplete="email" required maxLength={200} value={email} onChange={event => setEmail(event.target.value)} /></label>
            {website && <><label className="block text-sm font-medium">{T.phone}<Input className="mt-1.5 h-11" type="tel" autoComplete="tel" required maxLength={40} value={phone} onChange={event => setPhone(event.target.value)} /></label><p className="text-xs text-muted-foreground">{T.phoneNote}</p><label className="flex gap-2 text-sm"><input type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} />{T.consent(dealer)}</label></>}
            <Button type="submit" className="min-h-12 w-full" disabled={busy || sent}><Mail className="size-4" />{busy ? T.wait : sent ? T.codeSent : user && website ? T.startVerified : T.emailCode}{!busy && !sent && <ArrowRight />}</Button>
            {sent && <p role="status" className="text-sm">{T.checkEmail(returnSite?.label)}{T.emailEnglish && <span className="mt-1 block text-xs text-muted-foreground">{T.emailEnglish}</span>}</p>}
            {identity.error && <p role="alert" className="text-sm text-destructive">{T.reverify}</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </form>
          {sent && <form onSubmit={confirmCode} className="mt-4 space-y-3" aria-label="Enter verification code">
            <label className="block text-sm font-medium">{T.code}<Input className="mt-1.5 h-11 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required value={code} onChange={event => setCode(event.target.value)} /></label>
            <Button type="submit" className="min-h-12 w-full" disabled={busy}><ShieldCheck className="size-4" />{busy ? T.checkingCode : T.verifyStart}</Button>
            <Button variant="link" type="button" className="w-full text-sm underline" disabled={busy} onClick={() => { setSent(false); setCode(''); setError(''); }}>{T.newCode}</Button>
          </form>}
        </div>}
        <div className="mt-5 border-t border-border pt-4">
          <p className="text-xs leading-relaxed text-muted-foreground">{website ? T.aiNote(dealer) : T.aiNoteBasic(dealer)}</p>
          <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><Check className="mt-0.5 size-3.5 shrink-0" />{website ? T.inquiryNote(dealer) : T.leadNote}</p>
          <details className="mt-3 text-xs leading-relaxed text-muted-foreground">
            <summary className="flex cursor-pointer list-none items-center gap-2 py-1 font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"><ChevronDown className="size-3.5" />{T.details}</summary>
            <p className="mt-2">{T.details1}</p>
            <p className="mt-2">{T.details2}</p>
            <p className="mt-2 font-medium">{T.draft}</p>
          </details>
          <PolicyLinks />
        </div>
        <ChatDeliveryChoice scope={`${user?.id ?? 'unverified'}:${entry.kind}:${entry.token}`} draftScope={`${entry.kind}:${entry.token}`} />
        <TakeDaveBar compact token={entry.token} kind={entry.kind} dealer={dealer} vehicle={vehicle} {...(entry.selected ? { selected: entry.selected } : {})} {...(entry.source ? { source: entry.source } : {})} />
      </section>
    </div>
  </main>;
}

/** Receives only the already-authorized public resolver image; never fetches inventory. */
function WelcomePhoto({ photo, vehicle }: { photo: string | undefined; vehicle: string }) {
  const [failed, setFailed] = useState(false);
  return <div className="qr-welcome-photo mt-4 flex items-center justify-center overflow-hidden rounded-lg bg-muted">
    {photo && !failed ? <img src={photo} alt={vehicle} className="h-full w-full object-contain" onError={() => setFailed(true)} /> : <div className="px-4 text-center text-sm text-muted-foreground"><Car className="mx-auto mb-2 size-8" />Photo unavailable<p className="mt-1 text-xs">Ask the dealership for current photos.</p></div>}
  </div>;
}
