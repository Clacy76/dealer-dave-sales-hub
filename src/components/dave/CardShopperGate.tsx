import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Mail, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cardShopperStart, cardShopperStatus } from '@/lib/cards/shopper.functions';
import { hiLineContactSchema, type HiLineContact } from '@/lib/consumer/hiline-intake';
import { verifiedShopper } from '@/lib/consumer/qr-entry';
import { ENTRY_COPY } from '@/lib/dave/website-chat-i18n';
import type { PublicChatLanguage } from '@/lib/dave/public-chat-language';

const COPY = {
  en: {
    title: 'Verify to chat with D.A.I.V.E.',
    intro: (salesperson: string) => `Confirm your email with a code and provide your contact phone. Your inquiry goes to ${salesperson}.`,
    consent: (dealer: string, salesperson: string) => `I agree to share my name, verified email and contact phone with ${dealer} so ${salesperson} can respond about this inquiry. This is not consent for marketing or automated texts.`,
    note: (salesperson: string) => `A scan alone creates no lead. After verification and your agreement, an inquiry is created for ${salesperson}. Chat stays on this page unless you choose to share it with the contact form.`,
    finishError: 'We could not finish your verified sign-up. Please try again.',
  },
  es: {
    title: 'Verifique para chatear con D.A.I.V.E.',
    intro: (salesperson: string) => `Confirme su correo con un código y proporcione su teléfono de contacto. Su consulta será para ${salesperson}.`,
    consent: (dealer: string, salesperson: string) => `Acepto compartir mi nombre, correo verificado y teléfono de contacto con ${dealer} para que ${salesperson} responda a esta consulta. No autorizo mercadeo ni mensajes de texto automáticos.`,
    note: (salesperson: string) => `Escanear por sí solo no crea un cliente potencial. Después de verificar y con su autorización, se crea una consulta para ${salesperson}. El chat queda en esta página a menos que decida compartirlo con el formulario de contacto.`,
    finishError: 'No pudimos completar su registro verificado. Inténtelo de nuevo.',
  },
} as const;

export function CardShopperGate({ token, dealer, salesperson, lang, onReady, children }: {
  token: string;
  dealer: string;
  salesperson: string;
  lang: PublicChatLanguage;
  onReady: () => void;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const check = useServerFn(cardShopperStatus);
  const start = useServerFn(cardShopperStart);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [contact, setContact] = useState<HiLineContact | null>(null);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [completeFor, setCompleteFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const notified = useRef(false);
  const accountVerified = verifiedShopper(user);
  const E = ENTRY_COPY[lang];
  const C = COPY[lang];
  const queryKey = ['dealership-card-shopper', user?.id, token] as const;
  const status = useQuery({
    queryKey,
    queryFn: () => check({ data: { token } }),
    enabled: !loading && accountVerified,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const ready = accountVerified && !!user && (completeFor === user.id || status.data?.ready === true);

  useEffect(() => {
    const metadataName: unknown = user?.user_metadata?.['full_name'];
    setName(typeof metadataName === 'string' ? metadataName.slice(0, 80) : '');
    setEmail(user?.email ?? '');
  }, [user?.id, user?.email, user?.user_metadata]);

  useEffect(() => {
    if (ready && !notified.current) {
      notified.current = true;
      onReady();
    }
    if (!ready) notified.current = false;
  }, [ready, onReady]);

  async function finish(intake: HiLineContact, verifiedUserId?: string) {
    const result = await start({ data: { token, contact: intake } });
    if (!result?.ready) throw new Error(C.finishError);
    setCompleteFor(verifiedUserId ?? user?.id ?? null);
    await queryClient.invalidateQueries({ queryKey });
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const parsed = hiLineContactSchema.safeParse({ name, phone, consent });
      if (!parsed.success) throw new Error(E.errContact);
      setContact(parsed.data);
      if (accountVerified) {
        await finish(parsed.data);
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(email.trim()) || email.trim().length > 200) throw new Error(E.errGeneric);
      const { error: authError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/card/${token}`, data: { full_name: parsed.data.name } },
      });
      if (authError) throw new Error(E.errSend);
      setSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : E.errGeneric);
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const tokenValue = code.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(tokenValue)) throw new Error(E.errCodeFormat);
      if (!contact) throw new Error(E.errContact);
      const { data: authData, error: authError } = await supabase.auth.verifyOtp({ email: email.trim(), token: tokenValue, type: 'email' });
      if (authError) throw new Error(E.errCode);
      setCode('');
      await finish(contact, authData.user?.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : E.errVerify);
    } finally {
      setBusy(false);
    }
  }

  if (ready) return children;
  return <div className="rounded-lg border bg-card p-4 sm:p-5">
    {loading || (accountVerified && status.isPending) ? <div role="status" className="py-3 text-sm">{E.checking}</div> : <>
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-primary"><ShieldCheck className="size-4" />{E.privateLink}</p>
      <h3 className="font-display text-xl font-bold">{C.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{C.intro(salesperson)}</p>
      <form onSubmit={verify} className="mt-4 space-y-3">
        <label className="block text-sm font-medium">{E.name}<Input className="mt-1.5 h-11" autoComplete="name" required maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
        <label className="block text-sm font-medium">{E.email}<Input className="mt-1.5 h-11" type="email" autoComplete="email" required maxLength={200} readOnly={accountVerified} value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label className="block text-sm font-medium">{E.phone}<Input className="mt-1.5 h-11" type="tel" autoComplete="tel" required maxLength={40} value={phone} onChange={event => setPhone(event.target.value)} /></label>
        <p className="text-xs text-muted-foreground">{E.phoneNote}</p>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" required checked={consent} onChange={event => setConsent(event.target.checked)} />{C.consent(dealer, salesperson)}</label>
        <Button type="submit" className="min-h-12 w-full" disabled={busy || sent}><Mail className="size-4" />{busy ? E.wait : sent ? E.codeSent : accountVerified ? E.startVerified : E.emailCode}</Button>
        {sent && <p role="status" className="text-sm">{E.checkEmail()}{E.emailEnglish && <span className="mt-1 block text-xs text-muted-foreground">{E.emailEnglish}</span>}</p>}
        {(error || status.error) && <p role="alert" className="text-sm text-destructive">{error || E.reverify}</p>}
      </form>
      {sent && <form onSubmit={confirmCode} className="mt-4 space-y-3" aria-label="Enter verification code">
        <label className="block text-sm font-medium">{E.code}<Input className="mt-1.5 h-11 tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required value={code} onChange={event => setCode(event.target.value)} /></label>
        <Button type="submit" className="min-h-12 w-full" disabled={busy}><ShieldCheck className="size-4" />{busy ? E.checkingCode : E.verifyStart}</Button>
        <Button variant="link" type="button" className="w-full text-sm underline" disabled={busy} onClick={() => { setSent(false); setCode(''); setError(''); }}>{E.newCode}</Button>
      </form>}
      <p className="mt-4 border-t pt-3 text-xs leading-relaxed text-muted-foreground">{C.note(salesperson)}</p>
    </>}
  </div>;
}
