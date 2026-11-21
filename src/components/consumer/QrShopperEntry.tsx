import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Mail, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BrandLogo } from '@/components/BrandLogo';
import { PolicyLinks } from '@/components/legal/PolicyLinks';
import { qrShopperIdentity } from '@/lib/consumer/qr-entry.functions';
import { qrEntryPath, QR_VERIFICATION_PENDING, type QrEntry } from '@/lib/consumer/qr-entry';
import { TakeDaveBar } from './TakeDaveBar';
import { ChatDeliveryChoice } from './ChatDeliveryChoice';

/** Mounts no chat, prompt, inventory session or microphone until identity AND DB readiness are verified. */
export function QrShopperEntry({ entry, dealer, vehicle, children }: { entry: QrEntry; dealer: string; vehicle: string; children: ReactNode }) {
  const { user, loading } = useAuth();
  const check = useServerFn(qrShopperIdentity);
  const identity = useQuery({ queryKey: ['qr-verified-identity', user?.id], queryFn: () => check(), enabled: !loading && !!user, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const path = qrEntryPath(entry);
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
      try { sessionStorage.setItem(`dealeriq.qr-name:${entry.token}`, name.trim()); } catch { /* optional continuity */ }
      const { error: authError } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}${path}`, data: { full_name: name.trim() } } });
      if (authError) throw new Error('We could not send verification. Please try again later.');
      setSent(true);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Verification is unavailable. Please try again.'); }
    finally { setBusy(false); }
  }
  if (user && identity.data?.id === user.id && identity.data.ready && name.trim()) return <div key={`${user.id}:${entry.kind}:${entry.token}`}><div className="mx-auto max-w-xl px-4"><ChatDeliveryChoice scope={`${user.id}:${entry.kind}:${entry.token}`} draftScope={`${entry.kind}:${entry.token}`} /></div>{children}</div>;
  return <main className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 px-4 py-4"><p className="font-display text-lg font-bold break-words">{dealer}</p><BrandLogo className="max-w-40" /></div></header>
    <section className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <h1 className="font-display text-2xl font-bold leading-tight break-words">Welcome to {dealer}</h1>
      <p className="mt-2 text-sm font-medium text-primary">Powered by DealerIQ</p>
      <p className="mt-4 text-lg font-semibold break-words">{vehicle}</p>
      <h2 className="mt-4 font-display text-xl font-bold">Meet D.A.I.V.E.</h2>
      <p className="mt-1 text-sm text-muted-foreground">Dealer AI Virtual Expert</p>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm leading-relaxed"><li>Vehicle questions, features and a guided walkaround</li><li>Compare this dealership’s available inventory</li><li>Request a test drive from the team — time confirmed by the dealership</li></ul>
      <p className="mt-5 text-sm leading-relaxed">D.A.I.V.E. is AI. Your name, verified email and saved messages are available to authorized {dealer} staff, including while you chat. DealerIQ does not store microphone recordings.</p>
      <p className="mt-2 text-sm text-muted-foreground">Verification is not a lead or marketing opt-in. Contact requests and optional follow-up require separate consent.</p>
      <div className="mt-3"><PolicyLinks /></div>
      {loading || (user && identity.isPending) ? <p role="status" className="mt-6 text-sm">Checking your verified account…</p> : user && identity.data ? <div className="mt-6 space-y-3">
        <p className="flex items-center gap-2 text-sm"><ShieldCheck className="size-5 shrink-0 text-primary" />Email verified · {identity.data.email}</p>
        {!name.trim() && <label className="block text-sm font-medium">Name<Input autoComplete="name" maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>}
        <p role="status" className="text-sm text-muted-foreground">{QR_VERIFICATION_PENDING}</p>
        <Button asChild variant="outline" className="w-full"><Link to="/my-chats">My Chats</Link></Button>
      </div> : <form onSubmit={verify} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">Name<Input autoComplete="name" required maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
        <label className="block text-sm font-medium">Email<Input type="email" autoComplete="email" required maxLength={200} value={email} onChange={event => setEmail(event.target.value)} /></label>
        <Button type="submit" className="min-h-12 w-full" disabled={busy || sent}><Mail className="size-4" />{busy ? 'Sending verification…' : sent ? 'Verification link sent' : 'Email verification link'}</Button>
        {sent && <p role="status" className="text-sm">Check your email and open the verification link to return to this dealership. No chat has started.</p>}
        {identity.error && <p role="alert" className="text-sm text-destructive">Please verify your email again to continue.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>}
      <ChatDeliveryChoice scope={`${user?.id ?? 'unverified'}:${entry.kind}:${entry.token}`} draftScope={`${entry.kind}:${entry.token}`} />
      <div className="mt-6 border-t border-border pt-4 text-sm leading-relaxed"><h2 className="font-semibold">Keep your conversation with you</h2><p className="mt-2 text-muted-foreground">After verification, account-linked chats are in My Chats. Download or share a local transcript, or use Email my chat link to send a private link to your verified email.</p><p className="mt-2 text-muted-foreground">Use Take D.A.I.V.E. With You below to install on supported phones. On iPhone, open in Safari and choose Share → Add to Home Screen. Sign in with the same email in the installed app.</p></div>
    </section>
    <TakeDaveBar token={entry.token} kind={entry.kind} dealer={dealer} vehicle={vehicle} {...(entry.selected ? { selected: entry.selected } : {})} {...(entry.source?{source:entry.source}:{})} />
  </main>;
}