import { supabase } from '@/integrations/supabase/client';
import type { Inspection, InspectionPhoto } from '@/lib/consumer/inspection';
import type { DealerFields, AuctionInfo } from '@/lib/inspections/auction';
import type { Json } from '@/integrations/supabase/types';

const BUCKET = 'dealer-inspection-photos';
export type DealerInspection = Inspection & { dealer: DealerFields };
type StoredPhoto = { id: string; area: InspectionPhoto['area']; name: string; path: string };

/** Dealership-scoped inspection store. RLS limits rows/photos to members of `dealershipId`; consumer device inspections never pass through here. */
export function dealerStore(dealershipId: string) {
  const pathFor = (inspId: string, photoId: string) => `${dealershipId}/${inspId}/${photoId}.jpg`;
  return {
    async list(): Promise<DealerInspection[]> {
      const { data, error } = await supabase.from('dealer_inspections').select('*').eq('dealership_id', dealershipId).order('updated_at', { ascending: false }).limit(100);
      if (error) throw new Error('Dealership inspections could not be loaded.');
      const paths = data.flatMap(r => (r.photos as unknown as StoredPhoto[]).map(p => p.path));
      const urls = new Map<string, string>();
      if (paths.length) { const { data: s } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600); s?.forEach(x => { if (x.signedUrl && x.path) urls.set(x.path, x.signedUrl); }); }
      return data.map(r => ({
        id: r.id, createdAt: r.created_at, vehicle: r.vehicle as unknown as Inspection['vehicle'],
        photos: (r.photos as unknown as StoredPhoto[]).map(p => ({ id: p.id, area: p.area, name: p.name, image: urls.get(p.path) ?? '' })).filter(p => p.image),
        assessment: r.assessment as unknown as Inspection['assessment'], assessedAt: r.assessed_at,
        dealer: { mode: r.mode as DealerFields['mode'], vehicleId: r.vehicle_id, tradeInId: r.trade_in_id, candidate: r.acquisition_candidate, notes: r.notes, auction: r.auction as unknown as AuctionInfo | null, createdBy: r.created_by },
      }));
    },
    async save(i: DealerInspection) {
      const stored: StoredPhoto[] = [];
      for (const p of i.photos) {
        const path = pathFor(i.id, p.id);
        if (p.image.startsWith('data:')) {
          const blob = await (await fetch(p.image)).blob();
          const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
          if (error) throw new Error('A photo could not be saved to the dealership. Check your connection and try again.');
        }
        stored.push({ id: p.id, area: p.area, name: p.name.slice(0, 120), path });
      }
      const row = {
        id: i.id, dealership_id: dealershipId, mode: i.dealer.mode, vehicle_id: i.dealer.vehicleId, trade_in_id: i.dealer.tradeInId,
        acquisition_candidate: i.dealer.candidate, vin: i.vehicle.vin, vehicle: i.vehicle as unknown as NonNullable<Json>, photos: stored as unknown as NonNullable<Json>,
        assessment: i.assessment as unknown as NonNullable<Json>, assessed_at: i.assessedAt, auction: i.dealer.auction as unknown as NonNullable<Json>, notes: i.dealer.notes.slice(0, 4000),
      };
      const { error } = await supabase.from('dealer_inspections').upsert(row);
      if (error) throw new Error(error.message.includes('not in this dealership') ? error.message : 'Inspection could not be saved for this dealership.');
    },
    async remove(id: string) {
      const { data: row } = await supabase.from('dealer_inspections').select('photos').eq('id', id).maybeSingle();
      const { error } = await supabase.from('dealer_inspections').delete().eq('id', id);
      if (error) throw new Error('Only the inspector or a manager can delete this inspection.');
      const paths = ((row?.photos ?? []) as unknown as StoredPhoto[]).map(p => p.path);
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
    },
  };
}
