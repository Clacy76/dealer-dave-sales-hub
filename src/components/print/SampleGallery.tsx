import sticker from "@/assets/sample-qr-sticker.jpg";
import addendum from "@/assets/sample-addendum.jpg";
import label from "@/assets/sample-qr-label.jpg";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";

const SAMPLES = [
  { src: sticker, w: 912, h: 912, title: "Photo QR window sticker", note: "Vehicle photo behind a large QR and a D.A.I.V.E. call-to-action." },
  { src: addendum, w: 720, h: 960, title: "Dealer window addendum", note: "Dealer-added items kept separate from manufacturer equipment, with a clear total." },
  { src: label, w: 992, h: 672, title: "Small stock QR label", note: "Compact label for keys, windows or label printers." },
];

/** Illustrations only: QR codes and prices in these images are not real and never print. */
export function SampleGallery() {
  return (
    <section className="mb-6" aria-label="Sample designs">
      <h3 className="mb-2 text-sm font-semibold">Sample designs</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        {SAMPLES.map((s) => (
          <Dialog key={s.title}>
            <DialogTrigger asChild>
              <button className="group overflow-hidden rounded-xl border bg-card text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-md" aria-label={`Preview ${s.title}`}>
                <div className="relative aspect-[4/3] bg-muted">
                  <img src={s.src} alt={`${s.title} sample`} width={s.w} height={s.h} loading="lazy" className="size-full object-contain p-2" />
                  <Badge variant="secondary" className="absolute left-2 top-2">Sample template</Badge>
                </div>
                <div className="p-3"><p className="text-sm font-medium">{s.title}</p><p className="text-xs text-muted-foreground">{s.note}</p></div>
              </button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader><DialogTitle>{s.title}</DialogTitle><DialogDescription>Sample illustration. QR codes and prices shown are not real. Use the starter designs below to build a printable version with your vehicles.</DialogDescription></DialogHeader>
              <img src={s.src} alt={`${s.title} sample, large`} width={s.w} height={s.h} className="max-h-[70vh] w-full object-contain" />
            </DialogContent>
          </Dialog>
        ))}
      </div>
    </section>
  );
}
