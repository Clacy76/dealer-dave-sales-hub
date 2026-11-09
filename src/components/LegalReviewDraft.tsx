import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function LegalReviewDraft({ kind }: { kind: "privacy" | "terms" }) {
  const privacy = kind === "privacy";
  return <main className="mx-auto min-h-screen max-w-3xl px-6 py-12 text-foreground">
    <p role="status" className="border-l-4 border-destructive bg-destructive/10 p-4 font-semibold text-destructive">REVIEW REQUIRED · STAGING DRAFT · NOT AN APPROVED LEGAL POLICY</p>
    <h1 className="mt-8 font-display text-3xl font-semibold">DealerIQ {privacy ? "privacy notice" : "terms"} review</h1>
    <p className="mt-4 text-muted-foreground">No approved {privacy ? "privacy notice" : "terms of use"} is available here yet. This page is an owner review placeholder, not legal terms or a promise about how data is handled. Do not submit sensitive documents.</p>
    <h2 className="mt-8 text-xl font-semibold">Items awaiting approval</h2>
    <ul className="mt-4 list-disc space-y-3 pl-5 text-muted-foreground">
      {(privacy ? ["Identify the legal operator and the responsible dealership; supply a verified privacy contact.", "Approve the data inventory, purposes, consent, AI disclosure and customer rights process.", "Verify service providers, retention, deletion, security and optional sharing before describing them."] : ["Identify the legal operator, eligible users, dealership responsibilities and supported jurisdiction.", "Approve account rules, service limitations, customer consent and dispute provisions with counsel.", "Align dealership subscription terms and customer-facing terms with the separate marketing website."]).map(item => <li key={item}>{item}</li>)}
    </ul>
    <div className="mt-10 flex flex-wrap gap-3"><Button asChild variant="outline"><Link to="/">DealerIQ</Link></Button><Button asChild variant="ghost"><Link to={privacy ? "/terms" : "/privacy"}>{privacy ? "Terms review" : "Privacy review"}</Link></Button><Button asChild variant="outline"><Link to="/policies">All disclosure drafts</Link></Button></div>
  </main>;
}