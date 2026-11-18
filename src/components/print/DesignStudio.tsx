import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DESIGN_FIELDS, ELEMENT_LABELS, DEFAULT_DISCLOSURE, syncQr, validateDesign, type DesignElement, type ElementType, type Template } from '@/lib/print/model';
import { renderDesign } from '@/lib/print/render';
import {samplePhoto} from '@/lib/print/sample-photo';

const SAMPLE = {
  id: 'synthetic', title: '2026 Toyota Camry XSE (synthetic sample)', price: 32900, msrp: 34120, stock_number: 'TEST-001', vin: '4T1TEST0000000001', mileage: 12,
  exterior_color: 'Supersonic Red', dealer_name: 'Sample Dealership', destination: 'https://synthetic.invalid/TEST/vehicle',
  addendum: [
    { category: 'manufacturer_option', description: 'Premium audio package', price: 1290 },
    { category: 'dealer_accessory', description: 'Window tint (synthetic)', price: 399 },
    { category: 'dealer_fee', description: 'Documentation fee (synthetic)', price: null },
  ],
};

const snap = (n: number) => Math.round(n * 2) / 2;

export function DesignStudio({ value, onChange, canEdit }: { value: Template; onChange: (t: Template) => void; canEdit: boolean }) {
  const els = value.elements ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const drag = useRef<{ id: string; mode: 'move' | 'resize'; sx: number; sy: number; orig: DesignElement } | null>(null);
  const scale = Math.min(620 / value.width, 760 / value.height, 8); // screen px per mm
  const selected = els.find((e) => e.id === sel);

  useEffect(() => {
    let active = true;
    const id = setTimeout(() => {
      samplePhoto().then(photo=>renderDesign(value, {...SAMPLE,photo_data:photo}, true)).then((c) => { if (active) { setPreview(c.toDataURL()); setError(''); } }).catch((e) => { if (active) setError(e.message); });
    }, 150);
    return () => { active = false; clearTimeout(id); };
  }, [value]);

  const set = (next: DesignElement[]) => onChange(syncQr({ ...value, elements: next }));
  const patch = (id: string, p: Partial<DesignElement>) => set(els.map((e) => (e.id === id ? { ...e, ...p } : e)));

  function down(e: React.PointerEvent, el: DesignElement, mode: 'move' | 'resize') {
    if (!canEdit) return;
    e.stopPropagation(); e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    setSel(el.id);
    drag.current = { id: el.id, mode, sx: e.clientX, sy: e.clientY, orig: el };
  }
  function move(e: React.PointerEvent) {
    const d = drag.current; if (!d) return;
    const dx = (e.clientX - d.sx) / scale, dy = (e.clientY - d.sy) / scale; const o = d.orig;
    if (d.mode === 'move') patch(d.id, { x: Math.min(Math.max(0, o.x + snap(dx)), value.width - o.w), y: Math.min(Math.max(0, o.y + snap(dy)), value.height - o.h) });
    else {
      let w = snap(Math.min(Math.max(2, o.w + dx), value.width - o.x)), h = snap(Math.min(Math.max(2, o.h + dy), value.height - o.y));
      if (o.type === 'qr') { const s = Math.min(Math.max(w, h), value.width - o.x, value.height - o.y); w = h = s; }
      patch(d.id, { w, h });
    }
  }
  function add(type: ElementType) {
    const w = Math.min(type === 'qr' ? 25 : 40, value.width - 4), h = type === 'qr' ? w : Math.min(type === 'lineItems' ? 40 : 10, value.height - 4);
    const el: DesignElement = { id: `${type}-${crypto.randomUUID().slice(0, 6)}`, type, x: 2, y: 2, w, h, fontSize: type === 'disclosure' ? 6.5 : 9, ...(type === 'field' ? { field: 'price' } : {}), ...(type === 'text' ? { text: 'Your text' } : {}), ...(type === 'disclosure' ? { text: DEFAULT_DISCLOSURE } : {}), ...(type === 'lineItems' ? { field: 'dealer' } : {}) };
    set([...els, el]); setSel(el.id);
  }
  const issues = validateDesign(value);
  const num = (label: string, v: number | undefined, on: (n: number) => void, step = 0.5) => (
    <label className="text-xs">{label}<Input aria-label={label} type="number" step={step} value={v ?? ''} onChange={(e) => on(Number(e.target.value))} /></label>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[260px_1fr]">
      <fieldset disabled={!canEdit} className="min-w-0 space-y-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Add to design</p>
          <div className="flex flex-wrap gap-1">
            {(['title', 'field', 'text', 'dealer', 'logo', 'photo', 'lineItems', 'totals', 'disclosure', 'bar'] as ElementType[]).map((t) => (
              <Button key={t} size="sm" variant="outline" onClick={() => add(t)}><Plus />{ELEMENT_LABELS[t]}</Button>
            ))}
            {!els.some((e) => e.type === 'qr') && <Button size="sm" onClick={() => add('qr')}><Plus />QR code</Button>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {num('Safe area (mm)', value.safeInset, (n) => onChange({ ...value, safeInset: n }))}
          {num('Bleed (mm)', value.bleed, (n) => onChange({ ...value, bleed: n }), 0.25)}
        </div>
        {selected ? (
          <div className="space-y-3 rounded-md border p-3">
            <div className="flex items-center justify-between"><span className="text-sm font-semibold">{ELEMENT_LABELS[selected.type]}</span>
              <Button size="icon" variant="ghost" title="Remove element" aria-label="Remove element" onClick={() => { set(els.filter((e) => e.id !== selected.id)); setSel(null); }}><Trash2 /></Button></div>
            <div className="grid grid-cols-2 gap-2">
              {num('X (mm)', selected.x, (n) => patch(selected.id, { x: n }))}{num('Y (mm)', selected.y, (n) => patch(selected.id, { y: n }))}
              {num('Width (mm)', selected.w, (n) => patch(selected.id, selected.type === 'qr' ? { w: n, h: n } : { w: n }))}{num('Height (mm)', selected.h, (n) => patch(selected.id, selected.type === 'qr' ? { w: n, h: n } : { h: n }))}
              {!['qr', 'logo', 'photo', 'bar'].includes(selected.type) && num('Font (pt)', selected.fontSize, (n) => patch(selected.id, { fontSize: n }))}
            </div>
            {!['qr', 'logo', 'photo', 'bar', 'lineItems', 'totals'].includes(selected.type) && <div className="flex gap-2 text-xs">
              <label className="flex items-center gap-1"><input type="checkbox" checked={!!selected.bold} onChange={(e) => patch(selected.id, { bold: e.target.checked })} />Bold</label>
              <select aria-label="Alignment" className="h-8 rounded-md border bg-background px-1" value={selected.align ?? 'left'} onChange={(e) => patch(selected.id, { align: e.target.value as 'left' | 'center' | 'right' })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
            </div>}
            {selected.type === 'field' && <select aria-label="Vehicle field" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={selected.field} onChange={(e) => patch(selected.id, { field: e.target.value })}>{Object.entries(DESIGN_FIELDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
            {selected.type === 'lineItems' && <select aria-label="Line item group" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={selected.field} onChange={(e) => patch(selected.id, { field: e.target.value })}><option value="manufacturer">Manufacturer equipment</option><option value="dealer">Dealer accessories & fees</option></select>}
            {(selected.type === 'text' || selected.type === 'disclosure') && <textarea aria-label="Element text" maxLength={1200} className="min-h-24 w-full rounded-md border bg-background p-2 text-sm" value={selected.text ?? ''} onChange={(e) => patch(selected.id, { text: e.target.value })} />}
          </div>
        ) : <p className="text-xs text-muted-foreground">Drag boxes on the layout to move them; drag the corner to resize. Click a box to edit it.</p>}
      </fieldset>
      <div className="min-w-0 space-y-4">
        <div className="flex justify-between text-xs text-muted-foreground"><span>Layout · drag & drop</span><span>{value.width} × {value.height} mm · dashed line = safe area</span></div>
        <div className="print-proof-surface overflow-auto border p-4">
          <div className="crm-print-media relative mx-auto touch-none select-none bg-card shadow-card" style={{ width: value.width * scale, height: value.height * scale }} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerDown={() => setSel(null)}>
            {preview && <img src={preview} alt="" className="pointer-events-none absolute inset-0 h-full w-full opacity-60" />}
            <div className="pointer-events-none absolute border border-dashed border-primary/60" style={{ inset: (value.safeInset ?? 1.5) * scale }} />
            {els.map((el) => (
              <div key={el.id} role="button" aria-label={`${ELEMENT_LABELS[el.type]} box`} tabIndex={0} onPointerDown={(e) => down(e, el, 'move')}
                className={`absolute cursor-move border ${sel === el.id ? 'border-primary bg-primary/10' : 'border-foreground/30 hover:border-primary'}`}
                style={{ left: el.x * scale, top: el.y * scale, width: el.w * scale, height: el.h * scale }}>
                <span className="absolute left-0 top-0 bg-foreground/70 px-1 text-[10px] leading-4 text-background">{ELEMENT_LABELS[el.type]}{el.field ? ` · ${DESIGN_FIELDS[el.field] ?? el.field}` : ''}</span>
                {canEdit && <span aria-label="Resize" onPointerDown={(e) => down(e, el, 'resize')} className="absolute -bottom-1.5 -right-1.5 size-3 cursor-se-resize rounded-sm bg-primary" />}
              </div>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs text-muted-foreground">Rendered proof at 300 DPI · synthetic TEST sample · shown at physical size on a calibrated screen</p>
          <div className="crm-print-media print-proof-surface overflow-auto border p-4">{preview && !error && <img src={preview} alt="Rendered sticker proof" className="mx-auto shadow-card" style={{ width: `${value.width}mm`, maxWidth: 'none' }} />}</div>
        </div>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        {issues.map((e) => <p key={e} className="text-xs text-destructive">{e}</p>)}
      </div>
    </div>
  );
}
