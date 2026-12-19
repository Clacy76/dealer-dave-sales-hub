import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, LoaderCircle, MapPin, Phone, Search, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openSalesDirectoryLead, searchSalesDealerships } from "@/lib/sales/directory.functions";
import { COMPANY_TYPES, companyTypeLabel, type CompanyType, type DealershipSearchKind, type DirectoryResult } from "@/lib/sales/directory";
import { telHref } from "@/lib/sales/sales";
import { selectCls } from "./ProspectList";
import { useSalesListSession } from "@/lib/sales/list-session";

export function DealershipFinder({ userId, role }: { userId: string; role: string }) {
  const search = useServerFn(searchSalesDealerships);
  const openLead = useServerFn(openSalesDirectoryLead);
  const navigate = useNavigate();
  const session = useSalesListSession(userId, role);
  const { keyword, location, kind, companyType, results } = session.state;
  const vendor = companyType !== "dealership";
  const shownType = results?.[0]?.companyType ?? "dealership";
  const shownVendor = shownType !== "dealership";
  const setKeyword = (keyword: string) => session.set({ keyword });
  const setLocation = (location: string) => session.set({ location });
  const setKind = (kind: DealershipSearchKind) => session.set({ kind });
  const setCompanyType = (companyType: CompanyType) => session.set({ companyType });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);

  const runSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!location.trim()) { setError("Enter a city and state or a ZIP code."); return; }
    setLoading(true); setError(null);
    try {
      const response = await search({ data: { keyword, location, kind, companyType } });
      if (response.ok) session.set({ results: response.results, view: "find" });
      else setError(response.error);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Business search failed. Try again.");
    } finally { setLoading(false); }
  };

  const open = async (result: DirectoryResult) => {
    if (opening) return;
    setOpening(result.placeId); setError(null);
    try {
      const response = await openLead({ data: {
        placeId: result.placeId,
        name: result.name,
        address: result.address,
        city: result.city,
        state: result.state,
        phone: result.phone,
        website: result.website,
        companyType: result.companyType ?? "dealership",
      } });
      if (!response.ok) { setError(response.error); return; }
      session.set({ view: "find", results: results?.map((item) => item.placeId === result.placeId ? { ...item, existingProspectId: response.prospectId } : item) ?? null });
      await navigate({ to: "/sales/prospects/$prospectId", params: { prospectId: response.prospectId } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The lead could not be opened. Try again.");
    } finally { setOpening(null); }
  };

  return <div>
    <section className="rounded-lg border bg-card p-4 md:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="rounded-md bg-primary/10 p-2 text-primary"><Search className="size-5" /></span>
        <div><h2 className="font-semibold">{vendor ? "Find dealership vendors to call" : "Find new dealerships to call"}</h2><p className="text-sm text-muted-foreground">{vendor ? "Search real public business listings near a city or ZIP. A listing shows a local office, not proof the company serves dealerships; national vendors without a local office may not appear. Confirm fit and the decision-maker on the call." : "Search real public business listings. Store type is a search preference; confirm the right rooftop and decision-maker on the call."}</p></div>
      </div>
      <form onSubmit={runSearch} className="grid gap-3 lg:grid-cols-[1fr_1.2fr_1fr_1fr_auto] lg:items-end">
        <div className="grid gap-1"><Label htmlFor="directory-company-type">Search for</Label><select id="directory-company-type" className={selectCls} value={companyType} onChange={(e) => setCompanyType(e.target.value as CompanyType)}>{COMPANY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></div>
        <div className="grid gap-1"><Label htmlFor="directory-keyword">Name or keyword</Label><Input id="directory-keyword" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={vendor ? "Company name, floorplan, GAP…" : "Toyota, Auto Nation, used trucks…"} maxLength={160} /></div>
        <div className="grid gap-1"><Label htmlFor="directory-location">City/state or ZIP <span className="text-destructive">*</span></Label><Input id="directory-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Plano, TX or 75024" maxLength={120} required /></div>
        <div className="grid gap-1"><Label htmlFor="directory-kind">Dealership search</Label><select id="directory-kind" className={selectCls} value={kind} disabled={vendor} title={vendor ? "Applies to dealership searches only" : undefined} onChange={(e) => setKind(e.target.value as DealershipSearchKind)}><option value="all">All used-car dealerships</option><option value="independent">Independent used car</option><option value="franchise">Franchise used car</option></select></div>
        <Button type="submit" className="min-h-10" disabled={loading}>{loading ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <Search className="mr-2 size-4" />}{loading ? "Searching…" : vendor ? "Find Companies" : "Find Dealerships"}</Button>
      </form>
      <p className="mt-3 text-xs text-muted-foreground">One search per click, up to 10 results. Business data: <b>Google Maps</b>. Public business phone and website only; availability can change.</p>
    </section>

    {error && <div role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}
    {loading && <p role="status" className="mt-6 flex items-center gap-2 text-sm"><LoaderCircle className="size-4 animate-spin" />Searching Google Maps business listings…</p>}
    {!loading && results?.length === 0 && <div className="mt-4 rounded-lg border border-dashed p-8 text-center"><Store className="mx-auto mb-2 size-6 text-muted-foreground" /><h3 className="font-semibold">{vendor ? "No companies found" : "No dealerships found"}</h3><p className="mt-1 text-sm text-muted-foreground">{vendor ? "No public listing matched near this location. Try a company name or a larger nearby city. You can still use Add manually." : "Try a broader keyword, a nearby city, or All used-car dealerships. You can still use Add Dealership manually."}</p></div>}

    {results && results.length > 0 && <section className="mt-5" aria-label={shownVendor ? "Company search results" : "Dealership search results"}>
      <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-semibold">{results.length} business {results.length === 1 ? "result" : "results"}</h2><span className="text-xs text-muted-foreground">Source: Google Maps</span></div>
      {shownVendor && <p className="mb-3 text-xs text-muted-foreground">Searched as <b>{companyTypeLabel(shownType)}</b>. Listings near this location are not checked for fit; the type is saved on the lead and can be changed there.</p>}
      <div className="grid gap-3">{results.map((result) => <article key={result.placeId} className="rounded-lg border bg-card p-4">
        <div className="grid gap-4 xl:grid-cols-[1fr_auto] xl:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h3 className="text-base font-semibold">{result.name}</h3>{result.companyType && result.companyType !== "dealership" && <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{companyTypeLabel(result.companyType)}</span>}{result.existingProspectId && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Already in your leads</span>}</div>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" />{result.address}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {result.phone ? <a href={telHref(result.phone)} className="inline-flex items-center gap-1 text-primary hover:underline"><Phone className="size-3.5" />{result.phone}</a> : <span className="text-muted-foreground">Phone unavailable</span>}
              {result.website ? <a href={result.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">Website <ExternalLink className="size-3" /></a> : <span className="text-muted-foreground">Website unavailable</span>}
              {result.mapsUrl && <a href={result.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:underline">Google listing <ExternalLink className="size-3" /></a>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 xl:justify-end">
            {result.phone && <Button asChild variant="outline"><a href={telHref(result.phone)} aria-label={`Call ${result.name}`}><Phone className="mr-1 size-4" />Call</a></Button>}
            <Button onClick={() => open(result)} disabled={opening !== null}>{opening === result.placeId ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : null}{opening === result.placeId ? "Opening…" : result.existingProspectId ? "Open Lead" : "Add & Open Lead"}</Button>
          </div>
        </div>
      </article>)}</div>
    </section>}
  </div>;
}
