import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { vehicleTitle, type Vehicle } from '@/lib/inventory/queries';
import { downloadText } from '@/lib/inventory/csv';
import { addendumTotals, CATEGORY_LABELS, parseAddendumCSV, type LineCategory, type AddendumError, type AddendumRow } from '@/lib/print/addendum';

const usd = (n: number | null) => (n === null ? 'Not provided' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));

export function AddendumItems({ dealer, vehicles, canEdit }: { dealer: string; vehicles: Vehicle[]; canEdit: boolean }) {
  const qc = useQueryClient();
  const [vehicleId, setVehicleId] = useState('');
  const [parsed, setParsed] = useState<{ valid: AddendumRow[]; errors: AddendumError[] } | null>(null);
  const { data: items = [] } = useQuery({
    queryKey: ['addendum-items', dealer],
    queryFn: async () => { const { data, error } = await supabase.from('vehicle_addendum_items').select('*').eq('dealership_id', dealer).order('position'); if (error) throw error; return data; },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['addendum-items', dealer] });
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const mine = items.filter((i) => i.vehicle_id === vehicleId);
  const totals = addendumTotals(mine.map((i) => ({ category: i.category as LineCategory, description: i.description, price: i.price })), vehicle?.msrp, vehicle?.price);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const form = e.currentTarget;
    const raw = String(f.get('price') ?? '').trim();
    const price = raw === '' ? null : Number(raw);
    if (price !== null && (!Number.isFinite(price) || price < 0)) { toast.error('Enter a valid price or leave it blank'); return; }
    const { error } = await supabase.from('vehicle_addendum_items').insert({ dealership_id: dealer, vehicle_id: vehicleId, category: String(f.get('category')), description: String(f.get('description')).trim(), price, position: mine.length });
    if (error) { toast.error(error.message); return; }
    form.reset(); refresh();
  }
  async function remove(id: string) { const { error } = await supabase.from('vehicle_addendum_items').delete().eq('id', id); if (error) toast.error(error.message); else refresh(); }
  async function commit() {
    if (!parsed?.valid.length) return;
    const { data, error } = await supabase.rpc('replace_addendum_items', { _dealership_id: dealer, _rows: parsed.valid.map(({ row: _r, ...r }) => r) });
    if (error) { toast.error(error.message); return; }
    toast.success(`${data} line items imported. Earlier CSV items for those vehicles were replaced; manual items kept.`); setParsed(null); refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="space-y-4">
        <label className="block text-sm">Vehicle
          <select aria-label="Addendum vehicle" className="mt-1 block h-9 w-full rounded-md border bg-background px-2" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            <option value="">Choose a vehicle</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{vehicleTitle(v)} · {v.stock_number ?? v.vin ?? ''} ({items.filter((i) => i.vehicle_id === v.id).length} items)</option>)}
          </select>
        </label>
        {vehicle && <>
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground"><tr><th className="py-2">Item</th><th>Type</th><th className="text-right">Price</th><th /></tr></thead>
            <tbody>{mine.map((i) => <tr key={i.id} className="border-b"><td className="py-2">{i.description}</td><td className="text-xs">{CATEGORY_LABELS[i.category as LineCategory]}{i.source === 'csv' ? ' · CSV' : ''}</td><td className="text-right">{i.price === null ? 'Not provided' : usd(i.price)}</td><td className="text-right">{canEdit && <Button size="icon" variant="ghost" aria-label="Remove item" onClick={() => remove(i.id)}><Trash2 /></Button>}</td></tr>)}</tbody>
          </table>
          {mine.length === 0 && <p className="text-sm text-muted-foreground">No line items yet.</p>}
          {canEdit && <form onSubmit={add} className="flex flex-wrap items-end gap-2">
            <label className="min-w-48 flex-1 text-xs">Description<Input name="description" required maxLength={200} /></label>
            <label className="text-xs">Type<select name="category" className="block h-9 rounded-md border bg-background px-2 text-sm">{Object.entries(CATEGORY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="w-28 text-xs">Price ($)<Input name="price" type="number" min={0} step="0.01" placeholder="blank = n/a" /></label>
            <Button type="submit">Add item</Button>
          </form>}
          <dl className="grid max-w-md grid-cols-2 gap-1 rounded-md border p-3 text-sm">
            <dt>MSRP (as supplied)</dt><dd className="text-right">{usd(totals.msrp)}</dd>
            <dt>Dealer-added items</dt><dd className="text-right">{totals.dealer.length ? usd(totals.dealerTotal) : usd(0)}</dd>
            <dt className="font-semibold">MSRP + dealer additions</dt><dd className="text-right font-semibold">{usd(totals.msrpPlusDealer)}</dd>
            <dt className="font-semibold">Dealer selling price</dt><dd className="text-right font-semibold">{usd(totals.sellingPrice)}</dd>
          </dl>
          {totals.missingDealerPrices > 0 && <p className="text-xs text-warning-foreground">{totals.missingDealerPrices} dealer item(s) have no price, so the totals show "Not provided". Nothing is estimated.</p>}
          <p className="text-xs text-muted-foreground">Manufacturer equipment is listed for information and is never added to totals. Selling price is printed exactly as saved on the vehicle.</p>
        </>}
      </section>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <h3 className="font-semibold">Import line items from CSV</h3>
        <p className="text-xs text-muted-foreground">Columns: <code>vin</code> or <code>stock_number</code>, <code>category</code> (manufacturer / dealer accessory / dealer fee), <code>description</code>, <code>price</code> (blank = not provided). Vehicles are matched by VIN first, then stock number. Re-importing replaces earlier CSV items for the same vehicles; manual items are kept.</p>
        <Button size="sm" variant="ghost" onClick={() => downloadText('addendum-template.csv', 'vin,stock_number,category,description,price\n,STOCK123,dealer accessory,Window tint,399\n,STOCK123,manufacturer,Premium audio package,1290\n')}>Download sample CSV</Button>
        <label className="flex cursor-pointer items-center gap-2 text-sm"><Upload className="size-4" />
          <input aria-label="Addendum CSV" type="file" accept=".csv,text/csv" disabled={!canEdit} onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 5 * 1024 * 1024) { toast.error('CSV must be under 5 MB'); return; } setParsed(parseAddendumCSV(await file.text(), vehicles)); }} />
        </label>
        {parsed && <div className="space-y-2 text-sm">
          <p>{parsed.valid.length} valid rows · {parsed.errors.length} problems</p>
          {parsed.errors.slice(0, 8).map((er) => <p key={er.row + er.message} className="text-xs text-destructive">Row {er.row}: {er.message}</p>)}
          {parsed.errors.length > 0 && <Button size="sm" variant="outline" onClick={() => downloadText('addendum-errors.csv', 'row,message\n' + parsed.errors.map((er) => `${er.row},"${er.message.replace(/"/g, '""')}"`).join('\n'))}>Download problems</Button>}
          <Button size="sm" disabled={!canEdit || !parsed.valid.length || parsed.errors.length > 0} onClick={commit}>Import {parsed.valid.length} items</Button>
          {parsed.errors.length > 0 && <p className="text-xs text-muted-foreground">Fix every problem row first, so a partial file never changes addendums.</p>}
        </div>}
      </section>
    </div>
  );
}
