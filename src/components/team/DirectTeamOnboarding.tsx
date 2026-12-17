import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isDealerOwner } from "@/lib/team/roles";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS, type DealershipRole } from "@/lib/modules";
import { assignableTeamRoles } from "@/lib/team/access";
import { directOnboardingSchema, inPersonAccountSchema } from "@/lib/team/direct-onboarding";
import { createTeamAccountInPerson, directOnboardTeamMember } from "@/lib/team/direct-onboarding.functions";
import { setTeamRecoveryEmail } from "@/lib/team/recovery-email.functions";
import { recoveryEmailSchema } from "@/lib/auth/password-reset";

export function DirectTeamOnboarding({ dealershipId, roles, onComplete, initialEmail = "", initialRole = "consultant" }: {
  dealershipId: string;
  roles: string[];
  onComplete: () => void;
  initialEmail?: string;
  initialRole?: DealershipRole;
}) {
  const onboard = useServerFn(directOnboardTeamMember);
  const createInPerson = useServerFn(createTeamAccountInPerson);
  const saveRecovery = useServerFn(setTeamRecoveryEmail);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  async function applyRecovery(workEmail: string) {
    if (!recoveryEmail.trim()) return "";
    try {
      await saveRecovery({ data: { dealershipId, workEmail, recoveryEmail } });
      return ` Recovery email ${recoveryEmail.trim().toLowerCase()} was added. It starts receiving reset links once they confirm it under My Card & Profile while signed in.`;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Recovery email was not saved.";
      toast.warning(message);
      return ` Recovery email was not saved: ${message}`;
    }
  }
  const qc = useQueryClient();
  async function prepareCards() {
    const { error } = await supabase.rpc("prepare_dealership_profile_cards", { _dealer: dealershipId });
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["my-card"] }),
      qc.invalidateQueries({ queryKey: ["dealership-cards", dealershipId] }),
    ]);
    if (error) { toast.warning("Account access is ready, but the card list could not refresh. Save your profile in My Card & Profile to retry."); return " Card preparation needs a retry in My Card & Profile."; }
    return " Their digital card and QR code are ready in My Card & Profile. Add their photo when they sign in; no separate card creation is needed.";
  }
  const [inPerson, setInPerson] = useState(true);
  const [password, setPassword] = useState("");
  const options = assignableTeamRoles(roles).filter(role => !isDealerOwner([role]));
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [role, setRole] = useState<DealershipRole>(initialRole);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult("");
    setErrorMessage("");
    if (recoveryEmail.trim()) {
      const r = recoveryEmailSchema.safeParse(recoveryEmail);
      if (!r.success || r.data === email.trim().toLowerCase()) { const message = r.success ? "Use a personal email that's different from the work email." : r.error.issues[0]?.message ?? "Enter a valid recovery email"; setErrorMessage(message); toast.error(message); return; }
    }
    if (inPerson) {
      const p = inPersonAccountSchema.safeParse({ dealershipId, fullName, email, role, identityVerified: verified, password });
      if (!p.success) { const message = p.error.issues[0]?.message ?? "Check the account details."; setErrorMessage(message); toast.error(message); return; }
      setBusy(true);
      try {
        const saved = await createInPerson({ data: p.data });
        const cardMessage = await prepareCards();
        const recoveryMessage = await applyRecovery(p.data.email);
        setResult((saved.status === "attached"
          ? `${p.data.fullName} has ${ROLE_LABELS[p.data.role]} access. This is an existing account: the password entered here was not applied. They must use their existing password, choose “Use an email code” on the sign-in page, or use “Forgot password” to set a password.`
          : `${p.data.fullName}'s account is ready as ${ROLE_LABELS[p.data.role]}. They can sign in now with ${p.data.email} and the password you set — no email needed.`) + cardMessage + recoveryMessage);
        toast.success("Account ready to sign in.");
        setFullName(""); setEmail(""); setPassword(""); setRecoveryEmail(""); setRole("consultant"); setVerified(false);
        onComplete();
      } catch (error) {
        const message = error instanceof Error ? error.message : "The account could not be set up.";
        setErrorMessage(message); toast.error(message);
      } finally { setBusy(false); }
      return;
    }
    const parsed = directOnboardingSchema.safeParse({ dealershipId, fullName, email, role, identityVerified: verified });
    if (!parsed.success) { const message = parsed.error.issues[0]?.message ?? "Check the onboarding details."; setErrorMessage(message); toast.error(message); return; }
    if (!window.confirm(`Prepare ${parsed.data.fullName} as ${ROLE_LABELS[parsed.data.role]} at this dealership? New accounts receive an email code and get access only after it is verified.`)) return;
    setBusy(true);
    try {
      const saved = await onboard({ data: parsed.data });
      const message = saved.status === "attached" || saved.status === "already_attached"
        ? `${parsed.data.fullName}'s existing confirmed account now has ${ROLE_LABELS[parsed.data.role]} access. Their sign-in was not changed.`
        : saved.status === "code_sent"
          ? `A six-digit sign-in code was emailed to ${parsed.data.email}. ${parsed.data.fullName} gets access after entering it on the sign-in page.`
          : `Setup is saved, but the email code was not sent. Use Resend email code under Invitations. No access has been granted yet.`;
      const attachedNow = saved.status === "attached" || saved.status === "already_attached";
      setResult(message + (attachedNow ? await prepareCards() + await applyRecovery(parsed.data.email) : " Their QR card is prepared automatically when verified dealership access starts." + (recoveryEmail.trim() ? " Save the recovery email again after they verify." : "")));
      if (saved.status === "code_pending") toast.warning("Setup saved. The email code still needs to be sent.");
      else toast.success(saved.status === "attached" || saved.status === "already_attached" ? "Existing account has Sales Team access." : "Email code sent. Access activates after verification.");
      setFullName(""); setEmail(""); setRecoveryEmail(""); setRole("consultant"); setVerified(false);
      onComplete();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Direct onboarding could not finish.";
      setErrorMessage(message); toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="in-person-team-setup" aria-labelledby="direct-onboarding-title" className="mb-8 rounded-lg border bg-card p-5 shadow-card">
      <div className="mb-4 flex items-start gap-3">
        <MailCheck className="mt-1 size-5 text-primary" />
        <div>
          <h2 id="direct-onboarding-title" className="font-semibold">Onboard a salesperson now</h2>
          <p className="text-sm text-muted-foreground">Set them up while they sit with you, or email a six-digit code. Existing confirmed accounts keep their current sign-in; this form does not set or reset their password.</p>
          <p className="text-sm text-muted-foreground">Already sent an invitation? Use the same work email here. An earlier invitation does not prevent in-person setup; no new invitation is needed.</p>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="direct-name">Full name</Label><Input id="direct-name" required maxLength={120} autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="direct-email">Work email</Label><Input id="direct-email" required maxLength={254} type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="direct-role">Role</Label><select id="direct-role" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={event => setRole(event.target.value as DealershipRole)}>{options.map(option => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}</select></div>
        </div>
        <div className="max-w-sm space-y-1.5"><Label htmlFor="direct-recovery-email">Recovery email (optional)</Label><Input id="direct-recovery-email" type="email" maxLength={254} autoComplete="off" placeholder="Personal email, like Gmail" value={recoveryEmail} onChange={event => setRecoveryEmail(event.target.value)} /><p className="text-xs text-muted-foreground">Once they confirm it under My Card & Profile, Forgot password sends the reset link here as well as to the work email, so a work email filter can't block it. Already on the team? Enter their work email and this, then submit to add it.</p></div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="radio" name="direct-mode" checked={inPerson} onChange={() => setInPerson(true)} />They're with me — set a password now</label>
          <label className="flex items-center gap-2"><input type="radio" name="direct-mode" checked={!inPerson} onChange={() => setInPerson(false)} />Email them a code</label>
        </div>
        {inPerson ? (
          <div className="max-w-sm space-y-1.5"><Label htmlFor="direct-password">Password (at least 10 characters)</Label><Input id="direct-password" type="password" required autoComplete="new-password" minLength={10} maxLength={72} value={password} onChange={event => setPassword(event.target.value)} /><p className="text-xs text-muted-foreground">For new accounts or unfinished sign-ups only. Let them type it themselves. Existing accounts use their own password, an email code, or Forgot password.</p></div>
        ) : <p className="text-xs text-muted-foreground">For a new account, the salesperson chooses “Use an email code” on the sign-in page and enters the code. Access stays pending until verification.</p>}
        <label className="flex min-h-11 items-start gap-3 text-sm"><input className="mt-1" type="checkbox" required checked={verified} onChange={event => setVerified(event.target.checked)} /><span>I verified this person and confirmed that this work email belongs to them.</span></label>
        <Button type="submit" disabled={busy || options.length === 0}>{busy ? "Working…" : inPerson ? "Create account & launch" : "Prepare & email code"}</Button>
      </form>
      {errorMessage && <p role="alert" className="mt-4 rounded-md border border-destructive p-3 text-sm text-destructive">{errorMessage}</p>}
      {result && <div role="status" className="mt-4 rounded-md border border-success bg-success/10 p-3 text-sm"><p>{result}</p><Link className="mt-2 inline-block underline" to="/d/$dealershipId/profile" params={{ dealershipId }}>Open My Card & Profile</Link></div>}
    </section>
  );
}
