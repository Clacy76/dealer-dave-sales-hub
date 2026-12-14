import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { VehicleQrDialog } from "@/components/inventory/VehicleQrDialog";
import { VehicleCarfaxDialog } from "@/components/inventory/VehicleCarfaxReports";
import { useQuery } from "@tanstack/react-query";
import { Car, LayoutGrid, List, AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { primaryPhoto } from "@/lib/inventory/source-photos";
import { useWorkspace } from "@/lib/use-workspace";
import { canPrintInventory } from "@/lib/workspace-access";
import { canAttachCarfax } from "@/lib/inventory/carfax";
import { CONDITION_LABELS, STATUS_LABELS, canEditInventory, money, signedPhotoUrls, vehicleTitle, vehiclesQuery } from "@/lib/inventory/queries";

const selectCls = "h-9 rounded-md border bg-background px-2 text-sm";

/** viewOnly: salesperson workspace — list, search and details only; no QR, print or edit controls whatever the account's roles. */
export function InventoryList({ dealershipId, linkBase, viewOnly = false }: { dealershipId: string; linkBase?: string; viewOnly?: boolean }) {
  const { roles } = useWorkspace(dealershipId);
  const canPrint = !viewOnly && canPrintInventory(roles);
  const canEdit = !viewOnly && canEditInventory(roles);
  const detail = (vehicleId: string, cls: string, children: ReactNode) => viewOnly
    ? <Link to="/c/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId }} className={cls}>{children}</Link>
    : <Link to="/d/$dealershipId/inventory/$vehicleId" params={{ dealershipId, vehicleId }} className={cls}>{children}</Link>;
  const { data = [], isLoading, error } = useQuery(vehiclesQuery(dealershipId));
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const [condition, setCondition] = useState("");
  const [make, setMake] = useState("");
  const [sort, setSort] = useState("newest");
  const [view, setView] = useState<"cards" | "list">("cards");

  const makes = useMemo(() => [...new Set(data.map((v) => v.make).filter(Boolean))].sort() as string[], [data]);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = data.filter((v) => {
      if (status === "active" && (v.status === "sold" || v.status === "hidden")) return false;
      if (status === "missing" && !v.missing_since) return false;
      if (status && !["active", "missing"].includes(status) && v.status !== status) return false;
      if (condition && v.condition !== condition) return false;
      if (make && v.make !== make) return false;
      if (s && ![v.vin, v.stock_number, v.make, v.model, v.trim_level, v.exterior_color, String(v.year ?? "")].some((f) => f?.toLowerCase().includes(s))) return false;
      return true;
    });
    const by: Record<string, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      newest: (a, b) => b.created_at.localeCompare(a.created_at),
      price_asc: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
      price_desc: (a, b) => (b.price ?? -1) - (a.price ?? -1),
      year_desc: (a, b) => (b.year ?? 0) - (a.year ?? 0),
    };
    return [...list].sort(by[sort]);
  }, [data, q, status, condition, make, sort]);

  const coverPaths = filtered.map((v) => [...v.vehicle_photos].sort((a, b) => a.position - b.position)[0]?.storage_path).filter(Boolean) as string[];
  const { data: urls = {} } = useQuery({ queryKey: ["cover-urls", coverPaths], queryFn: () => signedPhotoUrls(coverPaths), staleTime: 30 * 60 * 1000 });

  if (isLoading) return <p role="status" className="text-muted-foreground">Loading inventory…</p>;
  if (error) return <p className="text-destructive">Could not load inventory: {(error as Error).message}</p>;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input aria-label="Search inventory" placeholder="Search VIN, stock, make, model…" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 w-64" />
        <select aria-label="Status filter" className={selectCls} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="active">Active (not sold/hidden)</option>
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          <option value="missing">Missing from last full import</option>
        </select>
        <select aria-label="Condition filter" className={selectCls} value={condition} onChange={(e) => setCondition(e.target.value)}>
          <option value="">Any condition</option>
          {Object.entries(CONDITION_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select aria-label="Make filter" className={selectCls} value={make} onChange={(e) => setMake(e.target.value)}>
          <option value="">Any make</option>
          {makes.map((m) => <option key={m}>{m}</option>)}
        </select>
        <select aria-label="Sort" className={selectCls} value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest added</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="year_desc">Year: newest</option>
        </select>
        <div className="ml-auto flex gap-1">
          <Button size="sm" variant={view === "cards" ? "default" : "outline"} onClick={() => setView("cards")} aria-label="Card view"><LayoutGrid className="size-4" /></Button>
          <Button size="sm" variant={view === "list" ? "default" : "outline"} onClick={() => setView("list")} aria-label="List view"><List className="size-4" /></Button>
        </div>
      </div>
      {canPrint && <Button asChild variant="outline" className="mb-3"><Link to="/d/$dealershipId/print" params={{dealershipId}}>Vehicle QR stickers</Link></Button>}
      <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">{filtered.length} of {data.length} vehicles</p>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          {data.length === 0 ? (viewOnly ? "No vehicles yet." : "No vehicles yet. Add one or import a CSV.") : "No vehicles match these filters."}
        </div>
      ) : view === "cards" ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((v) => {
            const cover = [...v.vehicle_photos].sort((a, b) => a.position - b.position)[0];
            const body = (
              <>
                <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-muted to-secondary">
                  <VehicleThumb url={primaryPhoto(cover ? urls[cover.storage_path] : undefined, cover ? [] : v.source_photo_urls)} alt={vehicleTitle(v)} />
                  {cover && isSample(cover.caption) && <Badge variant="secondary" className="absolute left-2 top-2">Sample image · not this vehicle</Badge>}
                  {(v.vehicle_photos.length || v.source_photo_urls.length) > 1 && <span className="absolute bottom-2 right-2 rounded bg-background/85 px-1.5 py-0.5 text-[11px] font-medium">{v.vehicle_photos.length || v.source_photo_urls.length} photos</span>}
                </div>
                <div className="space-y-1 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold leading-tight">{vehicleTitle(v)}</h3>
                    <Badge variant={v.status === "available" ? "default" : "secondary"}>{STATUS_LABELS[v.status]}</Badge>
                  </div>
                  <p className="font-display text-xl font-bold">{money(v.price)}</p>
                  <p className="text-xs text-muted-foreground">Stock {v.stock_number ?? "—"} · {CONDITION_LABELS[v.condition]}{v.mileage != null ? ` · ${v.mileage.toLocaleString()} mi` : ""}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{v.vin ?? "No VIN"}</p>
                  {v.missing_since && <p className="flex items-center gap-1 text-xs text-destructive"><AlertTriangle className="size-3" /> Missing from last full import</p>}
                </div>
              </>
            );
            return (
              <li data-crm-surface="vehicle" key={v.id} className="overflow-hidden rounded-xl border bg-card shadow-card transition hover:-translate-y-0.5 hover:shadow-md">
                {linkBase || viewOnly ? detail(v.id, "block hover:bg-accent/40", body) : body}
                {(!viewOnly || canAttachCarfax(v.condition)) && <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2">
                  {!viewOnly && <VehicleQrDialog vehicle={v} displayLink={{dealershipId,vehicleId:v.id,canChange:false,canPrint}} />}
                  {canAttachCarfax(v.condition) && <VehicleCarfaxDialog vehicle={v} canEdit={canEdit} />}
                </div>}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left"><tr>{["", "Vehicle", "Stock", "VIN", "Mileage", "Price", "Status", ...(viewOnly ? [] : ["QR"]), "CARFAX"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.id} className="border-t">
                  <td className="w-20 px-3 py-2">{(() => { const c = [...v.vehicle_photos].sort((a, b) => a.position - b.position)[0]; return <div className="relative h-12 w-16 overflow-hidden rounded bg-muted"><VehicleThumb url={primaryPhoto(c ? urls[c.storage_path] : undefined, c ? [] : v.source_photo_urls)} alt={vehicleTitle(v)} small />{c && isSample(c.caption) && <span className="absolute inset-x-0 bottom-0 bg-background/85 text-center text-[9px] font-semibold">SAMPLE</span>}</div>; })()}</td>
                  <td className="px-3 py-2">{linkBase || viewOnly ? detail(v.id, "font-medium text-primary hover:underline", vehicleTitle(v)) : vehicleTitle(v)}</td>
                  <td className="px-3 py-2">{v.stock_number ?? "—"}</td>
                  <td className="px-3 py-2 font-mono text-xs">{v.vin ?? "—"}</td>
                  <td className="px-3 py-2">{v.mileage?.toLocaleString() ?? "—"}</td>
                  <td className="px-3 py-2">{money(v.price)}</td>
                  <td className="px-3 py-2">{STATUS_LABELS[v.status]}{v.missing_since ? " · missing" : ""}</td>
                  {!viewOnly && <td className="px-3 py-2"><VehicleQrDialog vehicle={v} displayLink={{dealershipId,vehicleId:v.id,canChange:false,canPrint}} /></td>}
                  <td className="px-3 py-2">{canAttachCarfax(v.condition) ? <VehicleCarfaxDialog vehicle={v} canEdit={canEdit} /> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const isSample = (caption: string | null | undefined) => !!caption && /^SYNTHETIC SAMPLE/i.test(caption);

/** Signed private photo with a reliable fallback when missing, expired or broken. */
function VehicleThumb({ url, alt, small }: { url?: string | undefined; alt: string; small?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) return <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground"><Car className={small ? "size-5" : "size-10"} />{!small && <span className="text-xs">No photo yet</span>}</div>;
  return <img src={url} alt={alt} loading="lazy" onError={() => setBroken(true)} className="size-full object-cover" />;
}
