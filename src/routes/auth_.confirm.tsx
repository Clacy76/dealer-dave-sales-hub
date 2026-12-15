import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const schema = z.object({ token_hash: z.string().max(500).optional(), type: z.string().max(20).optional(), next: z.string().max(500).optional() });
const TYPES = ["signup", "invite", "magiclink", "recovery", "email_change"] as const;

export const Route = createFileRoute("/auth_/confirm")({
  validateSearch: schema,
  head: () => ({ meta: [{ title: "Confirm your email — DealerIQ" }, { name: "robots", content: "noindex" }] }),
  component: ConfirmPage,
});

function ConfirmPage() {
  const { token_hash, type, next } = Route.useSearch();
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const valid = !!token_hash && (TYPES as readonly string[]).includes(type ?? "");
  const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/app";
  // Recovery must open the password form; routing through /auth signs them into the app instead.
  const afterConfirm = type === "recovery"
    ? (dest.startsWith("/reset-password") ? dest : `/reset-password${dest !== "/app" ? `?next=${encodeURIComponent(dest)}` : ""}`)
    : dest;
  async function confirm() {
    setState("busy");
    const { error } = await supabase.auth.verifyOtp({ token_hash: token_hash!, type: type as (typeof TYPES)[number] });
    if (error) { setState("error"); return; }
    window.location.assign(afterConfirm);
  }
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <section className="w-full max-w-md rounded-lg border bg-card p-8 text-center shadow-card">
        <h1 className="font-display text-2xl font-bold">Confirm your email</h1>
        {!valid ? (
          <p className="mt-3 text-sm text-muted-foreground">This link is incomplete. Open the newest email from DealerIQ, or request a new one.</p>
        ) : state === "error" ? (
          <><p role="alert" className="mt-3 text-sm text-destructive">{type === "recovery" ? "This reset link has expired or was already used. Request a new one from the sign-in page." : "This link has expired or was already used. Request a new confirmation email, or enter the six-digit code from your email on the sign-in page."}</p>
            <Button className="mt-5 w-full" onClick={() => void navigate({ to: "/auth", search: { next: dest } })}>Go to sign in</Button></>
        ) : (
          <><p className="mt-3 text-sm text-muted-foreground">{type === "recovery" ? "Click below to continue, then choose a new password." : "Click below to finish setting up your DealerIQ account."}</p>
            <Button className="mt-5 w-full" disabled={state === "busy"} onClick={() => void confirm()}>{state === "busy" ? "Confirming…" : type === "recovery" ? "Continue to reset password" : "Confirm my email"}</Button></>
        )}
        <p className="mt-4 text-xs text-muted-foreground"><Link to="/auth" search={{ next: type === "recovery" ? (dest.startsWith("/reset-password") ? undefined : dest) : dest }} className="underline">Back to sign in</Link></p>
      </section>
    </main>
  );
}
