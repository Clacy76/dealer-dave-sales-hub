import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Trash2, Upload, Car } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { signedPhotoUrls, vehiclePhotosQuery } from "@/lib/inventory/queries";

const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

export function VehiclePhotos({ vehicleId, dealershipId, canEdit }: { vehicleId: string; dealershipId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const { data: photos = [] } = useQuery(vehiclePhotosQuery(vehicleId));
  const paths = photos.map((p) => p.storage_path);
  const { data: urls = {} } = useQuery({ queryKey: ["photo-urls", paths], queryFn: () => signedPhotoUrls(paths), staleTime: 30 * 60 * 1000 });
  const [busy, setBusy] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["vehicle-photos", vehicleId] }); qc.invalidateQueries({ queryKey: ["vehicles", dealershipId] }); };

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let pos = photos.length ? Math.max(...photos.map((p) => p.position)) + 1 : 0;
    for (const file of Array.from(files)) {
      if (!ALLOWED.includes(file.type)) { toast.error(`${file.name}: only JPG, PNG or WebP`); continue; }
      if (file.size > 10 * 1024 * 1024) { toast.error(`${file.name}: larger than 10 MB`); continue; }
      const path = `${dealershipId}/${vehicleId}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
      const up = await supabase.storage.from("vehicle-photos").upload(path, file, { contentType: file.type });
      if (up.error) { toast.error(`${file.name}: ${up.error.message}`); continue; }
      const { data: u } = await supabase.auth.getUser();
      const ins = await supabase.from("vehicle_photos").insert({ dealership_id: dealershipId, vehicle_id: vehicleId, storage_path: path, position: pos++, uploaded_by: u.user?.id ?? null });
      if (ins.error) { await supabase.storage.from("vehicle-photos").remove([path]); toast.error(ins.error.message); }
    }
    setBusy(false); refresh();
  }

  async function move(i: number, dir: -1 | 1) {
    const a = photos[i], b = photos[i + dir];
    if (!a || !b) return;
    await Promise.all([
      supabase.from("vehicle_photos").update({ position: b.position }).eq("id", a.id),
      supabase.from("vehicle_photos").update({ position: a.position }).eq("id", b.id),
    ]);
    refresh();
  }
  async function toggleApproved(id: string, approved: boolean) {
    const { error } = await supabase.from("vehicle_photos").update({ approved }).eq("id", id);
    if (error) toast.error(error.message); refresh();
  }
  async function remove(id: string, path: string) {
    if (!confirm("Delete this photo?")) return;
    const { error } = await supabase.from("vehicle_photos").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    await supabase.storage.from("vehicle-photos").remove([path]);
    refresh();
  }

  return (
    <section aria-label="Photos" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Photos ({photos.length})</h2>
        {canEdit && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
            <Upload className="size-4" /> {busy ? "Uploading…" : "Upload photos"}
            <input type="file" accept={ALLOWED.join(",")} multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} aria-label="Upload photos" />
          </label>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Photos are stored privately. Only photos marked "Approved for public" will be eligible for the public vehicle page (Phase 3). The first photo is the cover.</p>
      {photos.length === 0 ? (
        <div className="flex h-32 items-center justify-center rounded-lg border border-dashed text-muted-foreground"><Car className="mr-2" /> No photos yet</div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-lg border bg-card">
              <div className="relative aspect-[4/3] bg-muted">{urls[p.storage_path] && <img src={urls[p.storage_path]} alt={`Photo ${i + 1}`} className="size-full object-cover" />}{p.caption && /^SYNTHETIC SAMPLE/i.test(p.caption) && <span className="absolute inset-x-0 bottom-0 bg-background/90 px-2 py-1 text-[11px] font-semibold">Sample image — not a photo of this VIN</span>}</div>
              <div className="space-y-2 p-2 text-xs">
                <div className="flex items-center justify-between"><span>#{i + 1}{i === 0 ? " · cover" : ""}</span><span className={p.approved ? "text-primary" : "text-muted-foreground"}>{p.approved ? "Approved" : "Private"}</span></div>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="outline" className="size-7" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier"><ArrowLeft className="size-3" /></Button>
                    <Button size="icon" variant="outline" className="size-7" disabled={i === photos.length - 1} onClick={() => move(i, 1)} aria-label="Move later"><ArrowRight className="size-3" /></Button>
                    <label className="ml-auto flex items-center gap-1"><input type="checkbox" checked={p.approved} onChange={(e) => toggleApproved(p.id, e.target.checked)} /> Approved for public</label>
                    <Button size="icon" variant="ghost" className="size-7" onClick={() => remove(p.id, p.storage_path)} aria-label="Delete photo"><Trash2 className="size-3" /></Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
