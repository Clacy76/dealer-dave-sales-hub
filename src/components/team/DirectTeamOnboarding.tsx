import { useState } from "react";
import { isDealerOwner } from "@/lib/team/roles";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS, type DealershipRole } from "@/lib/modules";
import { assignableTeamRoles } from "@/lib/team/access";
import { directOnboardingSchema } from "@/lib/team/direct-onboarding";
import { directOnboardTeamMember } from "@/lib/team/direct-onboarding.functions";

export function DirectTeamOnboarding({ dealershipId, roles, onComplete }: {
  dealershipId: string;
  roles: string[];
  onComplete: () => void;
}) {
  const onboard = useServerFn(directOnboardTeamMember);
  const options = assignableTeamRoles(roles).filter(role => !isDealerOwner([role]));
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<DealershipRole>("consultant");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult("");
    const parsed = directOnboardingSchema.safeParse({ dealershipId, fullName, email, role, identityVerified: verified });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the onboarding details."); return; }
    if (!window.confirm(`Prepare ${parsed.data.fullName} as ${ROLE_LABELS[parsed.data.role]} at this dealership? New accounts receive an email code and get access only after it is verified.`)) return;
    setBusy(true);
    try {
      const saved = await onboard({ data: parsed.data });
      const message = saved.status === "attached"
        ? `${parsed.data.fullName}'s existing confirmed account now has ${ROLE_LABELS[parsed.data.role]} access. Their sign-in was not changed.`
        : saved.status === "code_sent"
          ? `A six-digit sign-in code was emailed to ${parsed.data.email}. ${parsed.data.fullName} gets access after entering it on the sign-in page.`
          : `Setup is saved, but the email code was not sent. Use Resend email code under Invitations. No access has been granted yet.`;
      setResult(message);
      if (saved.status === "code_pending") toast.warning("Setup saved. The email code still needs to be sent.");
      else toast.success(saved.status === "attached" ? "Existing account added to the Sales Team." : "Email code sent. Access activates after verification.");
      setFullName(""); setEmail(""); setRole("consultant"); setVerified(false);
      onComplete();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Direct onboarding could not finish.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="direct-onboarding-title" className="mb-8 rounded-lg border bg-card p-5 shadow-card">
      <div className="mb-4 flex items-start gap-3">
        <MailCheck className="mt-1 size-5 text-primary" />
        <div>
          <h2 id="direct-onboarding-title" className="font-semibold">Onboard a salesperson now</h2>
          <p className="text-sm text-muted-foreground">Email a six-digit sign-in code—no temporary password and no invitation link to send. Existing confirmed accounts are added immediately.</p>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="direct-name">Full name</Label><Input id="direct-name" required maxLength={120} autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="direct-email">Work email</Label><Input id="direct-email" required maxLength={254} type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="direct-role">Role</Label><select id="direct-role" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={event => setRole(event.target.value as DealershipRole)}>{options.map(option => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}</select></div>
        </div>
        <p className="text-xs text-muted-foreground">For a new account, the salesperson chooses “Use an email code” on the sign-in page and enters the code. Access stays pending until verification.</p>
        <label className="flex min-h-11 items-start gap-3 text-sm"><input className="mt-1" type="checkbox" required checked={verified} onChange={event => setVerified(event.target.checked)} /><span>I verified this person and confirmed that this work email belongs to them.</span></label>
        <Button type="submit" disabled={busy || options.length === 0}>{busy ? "Preparing…" : "Prepare & email code"}</Button>
      </form>
      {result && <p role="status" className="mt-4 rounded-md border border-success bg-success/10 p-3 text-sm">{result}</p>}
    </section>
  );
}
