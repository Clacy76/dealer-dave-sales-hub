import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Globe, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lookupDealerWebsite } from "@/lib/onboarding/website.functions";
import { emptyOnly, type DealerSuggestion } from "@/lib/onboarding/website";

export function WebsiteAutofill({ form, initialWebsite }: { form: React.RefObject<HTMLFormElement | null>; initialWebsite?: string | undefined }) {
  const lookup = useServerFn(lookupDealerWebsite);
  const [website, setWebsite] = useState(initialWebsite ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ source: string; candidates: DealerSuggestion[] } | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const generation = useRef(0);
  function apply(candidate: DealerSuggestion) {
    if (!form.current) return;
    const current: Record<string, string> = {};
    for (const key of ["name", "address", "city", "state", "postal", "phone", "website"]) {
      const input = form.current.elements.namedItem(key);
      if (input instanceof HTMLInputElement) current[key] = input.value;
    }
    const filled = emptyOnly(current, candidate);
    for (const [key, value] of Object.entries(filled)) {
      const input = form.current.elements.namedItem(key);
      if (input instanceof HTMLInputElement && input.value !== value) { input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); }
    }
    setReviewed(true);
  }
  async function fetchDetails() {
    const id = ++generation.current;
    setBusy(true); setError(""); setResult(null); setReviewed(false);
    try {
      const response = await lookup({ data: { website } });
      if (id !== generation.current) return;
      if (!response.ok) { setError(response.error); return; }
      setResult(response);
      const candidate = response.candidates[0];
      if (response.candidates.length === 1 && candidate?.local) apply(candidate);
    } catch { if (id === generation.current) setError("Website details could not be fetched. Try again or complete the form manually."); }
    finally { if (id === generation.current) setBusy(false); }
  }
  return <section className="space-y-3 border-b pb-5" aria-label="Website autofill">
    <Label htmlFor="autofill-website" className="flex items-center gap-2"><Globe className="size-4 shrink-0" />Dealership website</Label>
    <div className="flex flex-col gap-2 sm:flex-row">
      <Input id="autofill-website" value={website} placeholder="example.com" autoComplete="url" onChange={e => { generation.current++; setBusy(false); setResult(null); setWebsite(e.target.value); }} />
      <Button type="button" variant="outline" disabled={busy || !website.trim()} onClick={fetchDetails}><Search className="shrink-0" />{busy ? "Fetching…" : "Fetch details"}</Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {result && <div className="space-y-3 text-sm">
      <p>Source: <a className="break-all text-primary underline" href={result.source} target="_blank" rel="noreferrer">{result.source}</a></p>
      {result.candidates.length !== 1 && <p>Select your local store. No store has been guessed.</p>}
      {result.candidates.map((candidate, i) => <div key={i} className="space-y-1 border-l-2 border-primary pl-3">
        <p className="font-semibold">{candidate.name ?? "Unnamed listing"}{!candidate.local && " · Group or unconfirmed store"}</p>
        <p>{[candidate.address, candidate.city, candidate.state, candidate.postal].filter(Boolean).join(", ") || "Address not found"}</p>
        <p>{candidate.phone ?? "Phone not found"}</p>
        <p className="text-muted-foreground">{candidate.evidence}</p>
        {candidate.logo && <p>Suggested logo: <a className="break-all text-primary underline" href={candidate.logo} target="_blank" rel="noreferrer">Review source logo</a> · not saved</p>}
        {(result.candidates.length !== 1 || !candidate.local) && <Button type="button" variant="outline" size="sm" onClick={() => apply(candidate)}>Use these details</Button>}
      </div>)}
      {reviewed && <p role="status">Empty fields filled. Review before creating; your existing entries were preserved. Missing details remain blank.</p>}
      <p className="text-muted-foreground">Website details do not verify ownership or connect an inventory feed.</p>
    </div>}
  </section>;
}