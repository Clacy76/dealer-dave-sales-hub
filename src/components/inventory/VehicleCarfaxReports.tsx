import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, LoaderCircle, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { carfaxFileError, carfaxStoragePath, isPdfFile, canAttachCarfax } from "@/lib/inventory/carfax";
import { carfaxReportsQuery, vehicleTitle, type Vehicle } from "@/lib/inventory/queries";

const BUCKET = "vehicle-carfax-reports";

type CarfaxVehicle = Pick<Vehicle, "id" | "dealership_id" | "condition" | "year" | "make" | "model" | "trim_level" | "stock_number" | "vin">;

export function VehicleCarfaxDialog({ vehicle, canEdit }: { vehicle: CarfaxVehicle; canEdit: boolean }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`CARFAX reports for ${vehicleTitle(vehicle)}`}><FileText className="size-4" /> CARFAX</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>CARFAX · {vehicleTitle(vehicle)}</DialogTitle>
          <DialogDescription>Stock {vehicle.stock_number ?? "—"} · VIN {vehicle.vin ?? "—"}</DialogDescription>
        </DialogHeader>
        <VehicleCarfaxReports vehicle={vehicle} canEdit={canEdit} />
      </DialogContent>
    </Dialog>
  );
}

export function VehicleCarfaxReports({ vehicle, canEdit }: { vehicle: CarfaxVehicle; canEdit: boolean }) {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const pendingView = useRef<{ tab: Window | null; cancelled: boolean } | null>(null);
  const reportUrls = useRef(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const eligible = canAttachCarfax(vehicle.condition);
  const { data: reports = [], isLoading, error } = useQuery({ ...carfaxReportsQuery(vehicle.id), enabled: eligible });
  useEffect(() => {
    const urls = reportUrls.current;
    return () => {
      if (pendingView.current) {
        pendingView.current.cancelled = true;
        pendingView.current.tab?.close();
        pendingView.current = null;
      }
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, [vehicle.id, vehicle.dealership_id]);

  async function upload(file: File | undefined) {
    if (!file || busyRef.current || !canEdit || !eligible) return;
    const problem = carfaxFileError(file);
    if (problem) { toast.error(problem); return; }

    busyRef.current = true;
    setBusy(true);
    const reportId = crypto.randomUUID();
    const path = carfaxStoragePath(vehicle.dealership_id, vehicle.id, reportId);
    try {
      if (!(await isPdfFile(file))) throw new Error("This file does not contain a valid PDF header.");
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) throw new Error("Your session has expired. Sign in again before uploading.");
      const uploaded = await supabase.storage.from(BUCKET).upload(path, file, { contentType: "application/pdf", upsert: false });
      if (uploaded.error) throw new Error(uploaded.error.message);
      const inserted = await supabase.from("vehicle_carfax_reports").insert({
        id: reportId,
        dealership_id: vehicle.dealership_id,
        vehicle_id: vehicle.id,
        storage_path: path,
        original_file_name: file.name.slice(0, 255),
        file_size: file.size,
        mime_type: "application/pdf",
        uploaded_by: auth.user.id,
      });
      if (inserted.error) {
        await supabase.storage.from(BUCKET).remove([path]);
        throw new Error(inserted.error.message);
      }
      toast.success("CARFAX report uploaded.");
      await qc.invalidateQueries({ queryKey: ["vehicle-carfax-reports", vehicle.id] });
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The CARFAX report could not be uploaded.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function view(reportId: string, path: string) {
    if (pendingView.current) return;
    // Reserve the tab during the click; async window.open is blocked on Safari.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    const pending = { tab, cancelled: false };
    pendingView.current = pending;
    let url: string | null = null;
    setViewingId(reportId);
    try {
      // Download as the current user under storage RLS, never issue a bearer link.
      const { data, error: downloadError } = await supabase.storage.from(BUCKET).download(path);
      if (pending.cancelled) return;
      if (downloadError || !data) throw new Error("The private report could not be loaded. Check your dealership access and retry.");
      url = URL.createObjectURL(data);
      reportUrls.current.add(url);
      if (tab) tab.location.href = url;
      else {
        const link = document.createElement("a");
        link.href = url;
        link.download = "carfax.pdf";
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      const openedUrl = url;
      setTimeout(() => { URL.revokeObjectURL(openedUrl); reportUrls.current.delete(openedUrl); }, 60_000);
    } catch (cause) {
      tab?.close();
      if (url) { URL.revokeObjectURL(url); reportUrls.current.delete(url); }
      if (!pending.cancelled) toast.error(cause instanceof Error ? cause.message : "The CARFAX report could not be opened.");
    } finally {
      if (pendingView.current === pending) { pendingView.current = null; setViewingId(null); }
    }
  }

  async function remove(reportId: string, path: string, fileName: string) {
    if (deletingId || !window.confirm(`Delete ${fileName}? This cannot be undone.`)) return;
    setDeletingId(reportId);
    const deleted = await supabase.from("vehicle_carfax_reports").delete().eq("id", reportId).eq("vehicle_id", vehicle.id);
    if (deleted.error) {
      toast.error(deleted.error.message);
      setDeletingId(null);
      return;
    }
    const cleaned = await supabase.storage.from(BUCKET).remove([path]);
    if (cleaned.error) toast.error("The report was removed from this vehicle, but its private file could not be cleaned up.");
    else toast.success("CARFAX report deleted.");
    setDeletingId(null);
    await qc.invalidateQueries({ queryKey: ["vehicle-carfax-reports", vehicle.id] });
  }

  if (!eligible) return <p className="text-sm text-muted-foreground">CARFAX reports are available for used and certified vehicles.</p>;

  return (
    <section aria-label="CARFAX reports" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">CARFAX reports ({reports.length})</h2>
          <p className="text-xs text-muted-foreground">Private to dealership staff · PDF only · 20 MB maximum</p>
        </div>
        {canEdit && (
          <label className={buttonVariants({ size: "sm" })} aria-disabled={busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}
            {busy ? "Uploading…" : "Upload CARFAX"}
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="sr-only"
              disabled={busy}
              aria-label="Upload CARFAX PDF"
              onChange={(event) => void upload(event.target.files?.[0])}
            />
          </label>
        )}
      </div>

      {isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading CARFAX reports…</p> : error ? (
        <p role="alert" className="text-sm text-destructive">Could not load CARFAX reports: {(error as Error).message}</p>
      ) : reports.length === 0 ? (
        <div className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No CARFAX report uploaded for this vehicle.</div>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {reports.map((report) => (
            <li key={report.id} className="flex flex-wrap items-center gap-3 p-3">
              <FileText className="size-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={report.original_file_name}>{report.original_file_name}</p>
                <p className="text-xs text-muted-foreground">Uploaded {new Date(report.created_at).toLocaleString()} · {(report.file_size / 1024 / 1024).toFixed(2)} MB</p>
              </div>
              <Button size="sm" variant="outline" disabled={viewingId !== null} onClick={() => void view(report.id, report.storage_path)}>
                {viewingId === report.id ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} View PDF
              </Button>
              {canEdit && <Button size="icon" variant="ghost" disabled={deletingId !== null} onClick={() => void remove(report.id, report.storage_path, report.original_file_name)} aria-label={`Delete ${report.original_file_name}`}><Trash2 className="size-4" /></Button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
