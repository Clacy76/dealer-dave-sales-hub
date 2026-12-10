import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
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
  const options = assignableTeamRoles(roles).filter(role => role !== "owner");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<DealershipRole>("consultant");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult("");
    if (password !== confirmation) { toast.error("The password entries do not match."); return; }
    const parsed = directOnboardingSchema.safeParse({ dealershipId, fullName, email, role, temporaryPassword: password, identityVerified: verified });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the onboarding details."); return; }
    if (!window.confirm(`Onboard ${parsed.data.fullName} as ${ROLE_LABELS[parsed.data.role]} at this dealership now? An existing confirmed account keeps its current password; a new account uses this one-time password.`)) return;
    setBusy(true);
    try {
      const saved = await onboard({ data: parsed.data });
      const message = saved.status === "attached"
        ? `${parsed.data.fullName}'s existing account now has ${ROLE_LABELS[parsed.data.role]} access. Their password was not changed.`
        : `${parsed.data.fullName} is ready to sign in with the one-time password. Share it privately and ask them to change it.`;
      setResult(message);
      toast.success(saved.status === "attached" ? "Existing account added to the Sales Team." : "Salesperson onboarded. No invitation link sent.");
      setFullName(""); setEmail(""); setRole("consultant"); setPassword(""); setConfirmation(""); setVerified(false);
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
        <UserPlus className="mt-1 size-5 text-primary" />
        <div>
          <h2 id="direct-onboarding-title" className="font-semibold">Onboard a salesperson now</h2>
          <p className="text-sm text-muted-foreground">Create access in person without sending an invitation link. Existing confirmed accounts keep their password.</p>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="direct-name">Full name</Label><Input id="direct-name" required maxLength={120} autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="direct-email">Work email</Label><Input id="direct-email" required maxLength={254} type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="direct-role">Role</Label><select id="direct-role" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={event => setRole(event.target.value as DealershipRole)}>{options.map(option => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}</select></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="direct-password">One-time password</Label><Input id="direct-password" required minLength={12} maxLength={72} type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="direct-password-confirm">Repeat password</Label><Input id="direct-password-confirm" required minLength={12} maxLength={72} type="password" autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} /></div>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Use at least 12 characters. For a new account, share this password privately; it is never shown again or saved in the team list.</p>
        <label className="flex min-h-11 items-start gap-3 text-sm"><input className="mt-1" type="checkbox" required checked={verified} onChange={event => setVerified(event.target.checked)} /><span>I verified this person and confirmed that this work email belongs to them.</span></label>
        <Button type="submit" disabled={busy || options.length === 0}>{busy ? "Onboarding…" : "Onboard salesperson now"}</Button>
      </form>
      {result && <p role="status" className="mt-4 rounded-md border border-success bg-success/10 p-3 text-sm">{result}</p>}
    </section>
  );
}
