import { useServerFn } from "@tanstack/react-start";
import { requestPasswordReset } from "@/lib/auth/password-reset.functions";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { BrandLogo } from "@/components/BrandLogo";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDashboardPath } from "@/lib/use-dashboard-path";
import { safeDashboardNext } from "@/lib/dashboard-navigation";
import { isSalesNext, resetRedirect } from "@/lib/sales/login";

const searchSchema = z.object({ next: z.string().optional(), email: z.string().max(255).optional(), mode: z.enum(["signin", "signup"]).optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Sign in — DealerIQ Platform" },
      { name: "description", content: "Sign in to your DealerIQ dealership or consultant workspace." },
      { property: "og:title", content: "Sign in — DealerIQ Platform" },
      { property: "og:description", content: "Access your DealerIQ workspace." },
      { name: "theme-color", content: "#182331" },
      { name: "apple-mobile-web-app-title", content: "DealerIQ" },
    ],
    links: [{ rel: "manifest", href: "/manifest.webmanifest" }],
  }),
  component: AuthPage,
});

const safeNext = (n?: string) => safeDashboardNext(n) ?? "/app";

export function AuthPage() {
  const sendReset = useServerFn(requestPasswordReset);
  const { next, email: invitedEmail, mode: initialMode } = Route.useSearch();
  const salesLogin = isSalesNext(next);
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const dashboard = useDashboardPath();
  const [mode, setMode] = useState<"signin" | "signup">(initialMode ?? "signin");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState(invitedEmail ?? "");
  const [codeMode, setCodeMode] = useState(false);
  const [codeEmail, setCodeEmail] = useState(invitedEmail ?? "");
  const [code, setCode] = useState("");
  const [claimReady, setClaimReady] = useState(false);

  useEffect(() => {
    if (!user) { setClaimReady(false); return; }
    // Sales provisioning belongs to SalesShell, not dealership onboarding.
    if (salesLogin) { setClaimReady(true); return; }
    let current = true;
    setClaimReady(false);
    void (async () => {
      try {
        const { error } = await supabase.rpc("claim_direct_onboarding");
        if (error) toast.error("You signed in, but direct onboarding could not finish. Ask your manager to review your access.");
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["memberships"] }),
          qc.invalidateQueries({ queryKey: ["team"] }),
          qc.invalidateQueries({ queryKey: ["invitations"] }),
        ]);
      } catch {
        toast.error("You signed in, but direct onboarding could not finish. Ask your manager to review your access.");
      } finally { if (current) setClaimReady(true); }
    })();
    return () => { current = false; };
  }, [user, qc, salesLogin]);

  useEffect(() => {
    if (!user || !claimReady) return;
    const stored = sessionStorage.getItem("diq-next");
    const target = safeDashboardNext(next) ?? safeDashboardNext(stored ?? undefined);
    if (!target && !dashboard.ready) return;
    sessionStorage.removeItem("diq-next");
    navigate({ to: target ?? dashboard.path, replace: true });
  }, [user, claimReady, next, navigate, dashboard.ready, dashboard.path]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim().toLowerCase();
    const password = String(f.get("password") ?? "");
    setSubmittedEmail(email);
    setBusy(true);
    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth?next=${encodeURIComponent(safeNext(next))}`, data: { full_name: String(f.get("name") ?? "") } },
      });
      if (error) toast.error(/already registered/i.test(error.message) ? "That email already has an account. Sign in instead." : error.message);
      else setSent(true);
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error(error.message);
    }
    setBusy(false);
  }

  async function sendCode() {
    const parsed = z.string().trim().email().max(254).safeParse(codeEmail);
    if (!parsed.success) { toast.error("Enter your work email first."); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.data.toLowerCase(),
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth?next=${encodeURIComponent(safeNext(next))}` },
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("A new six-digit sign-in code was emailed to you.");
  }

  async function verifyCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = z.string().trim().email().max(254).safeParse(codeEmail);
    if (!parsed.success) { toast.error("Enter your work email."); return; }
    if (!/^\d{6}$/.test(code)) { toast.error("Enter the six-digit code from your email."); return; }
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: parsed.data.toLowerCase(), token: code, type: "email" });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("Email verified. Finishing your sign-in…");
  }

  async function forgot() {
    const input = document.getElementById("email") as HTMLInputElement | null;
    const email = input?.value.trim() ?? "";
    if (!email) { toast.error("Enter your email first."); return; }
    let error: Error | null = null;
    try { await sendReset({ data: { email, origin: window.location.origin, next } }); } catch (e) { error = e instanceof Error ? e : new Error("Reset could not be requested."); }
    if (error) toast.error(error.message);
    else toast.success("If that account exists, a reset link is on its way.");
  }

  async function google() {
    if (next) sessionStorage.setItem("diq-next", safeNext(next));
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (r.error) toast.error("Google sign-in failed. Please try again.");
  }

  async function resendConfirmation() {
    const email = submittedEmail || invitedEmail;
    if (!email) { toast.error("Enter your email and create your account first, or use Forgot password for an existing account."); return; }
    setBusy(true);
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${window.location.origin}/auth?next=${encodeURIComponent(safeNext(next))}` } });
    setBusy(false);
    if (error) toast.error(error.message); else toast.success("If confirmation is pending, a new confirmation email is on its way.");
  }

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="hidden bg-hero p-12 text-sidebar-accent-foreground md:flex md:flex-col md:justify-between">
        <span className="flex items-center gap-3"><BrandLogo className="h-auto w-[360px] max-w-full" /></span>
        <p className="max-w-sm font-display text-3xl font-bold leading-tight">Every vehicle, every consultant, every conversation, connected to D.A.I.V.E.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          {sent ? (
            <div role="status">
              <h1 className="text-2xl font-bold">Check your email</h1>
              <p className="mt-2 text-muted-foreground">If confirmation is needed, open the newest confirmation email for {submittedEmail}, then return here. Already verified or already have an account? Sign in instead—creating an account again does not renew your invitation. {salesLogin && "Use the exact email your DealerIQ administrator approved; creating an account alone does not grant Sales CRM access."}</p>
              <Button variant="outline" className="mt-4" onClick={() => { setSent(false); setMode("signin"); }}>Back to sign in</Button>
              <Button variant="link" className="mt-2 block px-0" disabled={busy} onClick={() => void resendConfirmation()}>Resend account confirmation</Button>
              {!salesLogin && <Button variant="link" className="block px-0" onClick={() => { setSent(false); setMode("signin"); setCodeEmail(submittedEmail); setCodeMode(true); }}>Sign in with an email code</Button>}
            </div>
          ) : (
            <>
              <BrandLogo plate className="mb-6 md:hidden" />
              <h1 className="text-2xl font-bold">{salesLogin ? mode === "signin" ? "Sales Team Login" : "Create your Sales login" : codeMode ? "Sign in with an email code" : mode === "signin" ? "Sign in" : "Create your account"}</h1>
              <p className="mt-1 text-sm text-muted-foreground">{salesLogin ? "DealerIQ’s internal sales team — no dealership setup required." : "Dealership staff and consultants."}</p>
              {salesLogin && <p className="mt-3 text-sm text-muted-foreground">First time? Use the exact email your administrator invited or pre-approved. Create and confirm your account, then sign in here. Account creation alone never grants CRM access.</p>}
              {mode === "signin" && !codeMode && !salesLogin && (
                <>
                  <Button variant="outline" className="mt-6 w-full" onClick={google} type="button">Continue with Google</Button>
                  <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" /></div>
                </>
              )}
              {codeMode ? (
                <form key="email-code" onSubmit={verifyCode} className="mt-6 space-y-4">
                  <p className="text-sm text-muted-foreground">Use the code your manager sent, or request a new code for your existing account.</p>
                  <div className="space-y-1.5"><Label htmlFor="code-email">Work email</Label><Input id="code-email" type="email" required maxLength={254} autoComplete="email" value={codeEmail} onChange={event => setCodeEmail(event.target.value)} /></div>
                  <div className="space-y-1.5"><Label htmlFor="email-code">Six-digit code</Label><Input id="email-code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} className="tracking-widest" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></div>
                  <Button type="submit" className="w-full" disabled={busy}>{busy ? "Checking…" : "Verify & sign in"}</Button>
                  <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void sendCode()}>Email me a new code</Button>
                </form>
              ) : (
                <form key={mode} onSubmit={submit} className="mt-6 space-y-4">
                  {mode === "signup" && <div className="space-y-1.5"><Label htmlFor="name">Full name</Label><Input id="name" name="name" required maxLength={100} autoComplete="name" /></div>}
                  <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required autoComplete="email" defaultValue={submittedEmail || invitedEmail} /></div>
                  <div className="space-y-1.5"><Label htmlFor="password">Password</Label><Input id="password" name="password" type="password" required minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"} /></div>
                  <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</Button>
                </form>
              )}
              {mode === "signin" && !salesLogin && <Button type="button" variant="ghost" className="mt-3 w-full" onClick={() => { setCodeMode(!codeMode); setCode(""); }}>{codeMode ? "Use password or Google instead" : "Use an email code"}</Button>}
              <details className="mt-6 border-t border-border pt-4 text-sm"><summary className="cursor-pointer font-semibold">Install the DealerIQ staff app</summary><div className="mt-3"><InstallAppButton label="Install DealerIQ" /></div></details>
              {mode === "signin" && !codeMode && <Button type="button" variant="link" className="mt-4 block px-0" onClick={forgot}>Forgot password?</Button>}
              <Button type="button" variant="link" className="mt-2 block px-0" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setCodeMode(false); }}>{mode === "signin" ? salesLogin ? "First time? Create your login" : "New to DealerIQ? Create an account" : "Already have an account? Sign in"}</Button>
              {invitedEmail && <Button type="button" variant="link" disabled={busy} className="px-0" onClick={() => void resendConfirmation()}>Resend account confirmation</Button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
