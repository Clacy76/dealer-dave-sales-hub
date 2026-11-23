import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, Car, Check, ChevronDown, Mail, MessageSquare, ShieldCheck, Sparkles } from 'lucide-react';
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

/** Mounts no chat, prompt, inventory session or microphone until identity AND DB readiness are verified. */
export function QrShopperEntry({ entry, dealer, vehicle, photo, returnSite, children, websiteChat }: { entry: QrEntry; dealer: string; vehicle: string; photo?: string; returnSite?: { label: string; url: string }; children?: ReactNode; websiteChat?: (contact: HiLineContact) => ReactNode }) {
  const { user, loading } = useAuth();
  const website = isHiLineWebsite(entry);
  const [phone, setPhone] = useState(''), [consent, setConsent] = useState(false), [accepted, setAccepted] = useState<HiLineContact | null>(null);
  const check = useServerFn(qrShopperIdentity);
  const identity = useQuery({ queryKey: ['qr-verified-identity', user?.id, entry.kind, entry.token, entry.source], queryFn: () => check({ data: { kind: entry.kind, token: entry.token, ...(entry.source ? {source:entry.source} : {}) } }), enabled: !loading && !!user, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [code, setCode] = useState('');
  const path = qrEntryPath(entry);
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
      if (!name.trim()) throw new Error('Enter your name');
      if (website) setAccepted(hiLineContactSchema.parse({name, phone, consent}));
      if (user && identity.data?.id === user.id) return;
      try { sessionStorage.setItem(`dealeriq.qr-name:${entry.token}`, name.trim()); } catch { /* optional continuity */ }
      const { error: authError } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}${path}`, data: { full_name: name.trim() } } });
      if (authError) throw new Error('We could not send verification. Please try again later.');
      setSent(true);
    } catch (reason) { setError(reason instanceof Error ? (reason.name === 'ZodError' ? 'Enter your name and valid phone, and agree to dealer contact before continuing.' : reason.message) : 'Verification is unavailable. Please try again.'); }
    finally { setBusy(false); }
  }
  /** Same-window verification: works inside the dealer website frame, no new tab or cross-site storage hand-off. */
  async function confirmCode(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const token = code.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(token)) throw new Error('Enter the numeric code from your email');
      const { error: authError } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
      if (authError) throw new Error('That code is incorrect or expired. Check the newest email, or send a new code.');
      setCode('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Verification failed. Please try again.'); }
    finally { setBusy(false); }
  }
  const contact = identity.data?.websiteContact ?? accepted;
  if (user && identity.data?.id === user.id && identity.data.ready && name.trim() && (!website || contact)) return <div key={`${user.id}:${entry.kind}:${entry.token}`}><div className="mx-auto max-w-xl px-4"><ChatDeliveryChoice scope={`${user.id}:${entry.kind}:${entry.token}`} draftScope={`${entry.kind}:${entry.token}`} /></div>{website && contact && websiteChat ? websiteChat(contact) : children}</div>;
  const isVehicle = entry.kind === 'vehicle' || !!entry.selected;
  return <main className="qr-welcome min-h-screen text-foreground">
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8 sm:py-6">
        <p className="min-w-0 font-display text-lg font-bold leading-tight break-words sm:text-2xl">{dealer}</p>
        <div className="shrink-0"><p className="mb-1 text-right text-[11px] text-muted-foreground">Powered by DealerIQ</p><BrandLogo className="h-auto w-28 sm:w-40" /></div>
      </div>
    </header>
    <div className="mx-auto grid max-w-6xl gap-6 px-5 py-5 sm:px-8 sm:py-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start lg:gap-12">
      <section className="min-w-0" aria-label={isVehicle ? 'Your scanned vehicle' : 'Dealership welcome'}>
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase"><Sparkles className="size-4 text-primary" />{isVehicle ? 'Your vehicle. Your questions.' : 'Your dealership. Your next drive.'}</p>
        <h1 className="font-display text-2xl font-bold leading-tight break-words sm:text-3xl">{isVehicle ? vehicle : `Welcome to ${dealer}`}</h1>
        {isVehicle && <p className="mt-2 text-sm text-muted-foreground">Welcome to {dealer}</p>}
        {isVehicle && <WelcomePhoto key={photo ?? entry.token} photo={photo} vehicle={vehicle} />}
        <div className={isVehicle ? 'mt-4 hidden lg:block' : 'mt-5'}>
          <h2 className="font-display text-xl font-bold sm:text-2xl">Meet D.A.I.V.E.</h2>
          <p className="mt-1 text-sm text-muted-foreground">Dealer AI Virtual Expert</p>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">{isVehicle ? 'Ask about this vehicle, explore its features, or take a guided walkaround.' : 'Have a vehicle in mind? Tell me what caught your eye, or what you need from your next car.'}</p>
        </div>
        <ul aria-label="Conversation topics after verification" className="mt-4 flex flex-wrap gap-2 text-xs">
          <li className="qr-welcome-chip"><MessageSquare className="size-3.5" />Vehicle questions</li>
          <li className="qr-welcome-chip"><Car className="size-3.5" />Walkaround</li>
          <li className="qr-welcome-chip"><Sparkles className="size-3.5" />Compare inventory</li>
        </ul>
        <p className="mt-3 hidden text-xs leading-relaxed text-muted-foreground lg:block">You can also request a test drive; the dealership confirms availability and timing.</p>
      </section>
      <section className="qr-welcome-status min-w-0 rounded-lg border border-border bg-card p-5 sm:p-7" aria-label="Shopper verification">
        {loading || (user && identity.isPending) ? <div role="status" className="py-5"><ShieldCheck className="mb-4 size-7 text-primary" /><h2 className="font-display text-xl font-bold">Checking your account…</h2></div> : user && identity.data && (!website || !identity.data.ready) ? <div>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-primary"><ShieldCheck className="size-5 shrink-0" />Email verified</p>
          <h2 className="font-display text-2xl font-bold">You’re verified.</h2>
          <p role="status" className="mt-2 text-sm leading-relaxed text-muted-foreground">Your email stays verified. Secure chat setup is pending; no conversation has started here.</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">An isolated test environment is needed to validate account-linked chat before it can be enabled.</p>
          {!name.trim() && <label className="mt-4 block text-sm font-medium">Name<Input autoComplete="name" maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>}
          <Button asChild className="mt-5 min-h-12 w-full"><Link to="/my-chats" search={{ returnTo: path }}><MessageSquare />My Chats<ArrowRight /></Link></Button>
          <p className="mt-2 text-xs text-muted-foreground">View conversations already linked to your account.</p>
          {returnSite && <Button asChild variant="outline" className="mt-3 min-h-12 w-full"><a href={returnSite.url} target="_top" rel="noopener">Back to {returnSite.label} website</a></Button>}
        </div> : <div>
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-primary"><ShieldCheck className="size-4" />A private link to your conversations</p>
          <h2 className="font-display text-2xl font-bold">Let’s get acquainted.</h2>
          <p className="mt-2 text-sm text-muted-foreground">Verify your email before chatting with D.A.I.V.E.</p>
          <form onSubmit={verify} className="mt-5 space-y-4">
            <label className="block text-sm font-medium">Name<Input className="mt-1.5 h-11" autoComplete="name" required maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
            <label className="block text-sm font-medium">Email<Input className="mt-1.5 h-11" type="email" autoComplete="email" required maxLength={200} value={email} onChange={event => setEmail(event.target.value)} /></label>
            {website && <><label className="block text-sm font-medium">Contact phone<Input className="mt-1.5 h-11" type="tel" autoComplete="tel" required maxLength={40} value={phone} onChange={event => setPhone(event.target.value)} /></label><p className="text-xs text-muted-foreground">Phone is required for contact, not SMS-verified. No text message will be sent.</p><label className="flex gap-2 text-sm"><input type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} />I agree to share my name, verified email, contact phone and conversation with Hi Line Motors and receive a response about this inquiry. Not marketing or automated-text consent.</label></>}
            <Button type="submit" className="min-h-12 w-full" disabled={busy || sent}><Mail className="size-4" />{busy ? 'Please wait…' : sent ? 'Code sent' : user && website ? 'Start verified chat' : 'Email me a code'}{!busy && !sent && <ArrowRight />}</Button>
            {sent && <p role="status" className="text-sm">Check your email. Enter the code here to keep chatting on this page{returnSite ? ` inside the ${returnSite.label} website` : ''}. No chat has started.</p>}
            {identity.error && <p role="alert" className="text-sm text-destructive">Please verify your email again to continue.</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </form>
          {sent && <form onSubmit={confirmCode} className="mt-4 space-y-3" aria-label="Enter verification code">
            <label className="block text-sm font-medium">Verification code<Input className="mt-1.5 h-11 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required value={code} onChange={event => setCode(event.target.value)} /></label>
            <Button type="submit" className="min-h-12 w-full" disabled={busy}><ShieldCheck className="size-4" />{busy ? 'Checking code…' : 'Verify and start'}</Button>
            <Button variant="link" type="button" className="w-full text-sm underline" disabled={busy} onClick={() => { setSent(false); setCode(''); setError(''); }}>Send a new code</Button>
          </form>}
        </div>}
        <div className="mt-5 border-t border-border pt-4">
          <p className="text-xs leading-relaxed text-muted-foreground">D.A.I.V.E. is AI. Your name, verified email{website ? ', contact phone' : ''} and saved messages can be reviewed by authorized {dealer} staff, including during chat. No microphone recordings are stored.</p>
          <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><Check className="mt-0.5 size-3.5 shrink-0" />{website ? 'After verification and your agreement, a Hi Line inquiry is created with this conversation. D.A.I.V.E. opens here automatically when secure chat is active.' : 'Verification is not a marketing opt-in or a CRM lead.'}</p>
          <details className="mt-3 text-xs leading-relaxed text-muted-foreground">
            <summary className="flex cursor-pointer list-none items-center gap-2 py-1 font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"><ChevronDown className="size-3.5" />Privacy & conversation details</summary>
            <p className="mt-2">Contact requests and follow-up need separate consent. Test-drive requests require dealership confirmation. Account-linked chats are in My Chats; download or share a transcript, or request a private email link where supported. Older anonymous chats are not attached automatically.</p>
            <p className="mt-2">Install on supported phones below. On iPhone, use Safari → Share → Add to Home Screen, then sign in with the same email.</p>
            <p className="mt-2 font-medium">Disclosures are drafts requiring legal review.</p>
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
