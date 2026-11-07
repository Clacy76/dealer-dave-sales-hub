import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AVERY_PRESETS, customPreset, presetLayout, validatePreset, type AveryPreset } from '@/lib/print/avery';
import { designPreset, type Layout, type Template } from '@/lib/print/model';

type Use = 'qr-label' | 'sticker' | 'addendum';
const f = (n: number) => `${(n / 25.4).toFixed(3)}" (${n.toFixed(1)} mm)`;

export function AveryPicker({ onApply, canEdit }: { onApply: (t: Template, l: Layout, label: string) => void; canEdit: boolean }) {
  const [id, setId] = useState('5163');
  const [use, setUse] = useState<Use>('sticker');
  const [m, setM] = useState({ labelW: 101.6, labelH: 50.8, rows: 5, columns: 2, marginX: 3.97, marginY: 12.7, pitchX: 106.36, pitchY: 50.8 });
  const preset: AveryPreset = id === 'custom' ? customPreset(m) : AVERY_PRESETS.find((p) => p.id === id)!;
  const errors = validatePreset(preset);
  const field = (k: keyof typeof m, label: string) => (
    <label key={k} className="text-xs">{label}<Input aria-label={label} type="number" step={k === 'rows' || k === 'columns' ? 1 : 0.01} value={m[k]} onChange={(e) => setM({ ...m, [k]: Number(e.target.value) })} /></label>
  );
  return (
    <section className="mb-6 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-64 flex-1 text-sm">Avery product / sheet
          <select aria-label="Avery product" className="mt-1 block h-9 w-full rounded-md border bg-background px-2" value={id} onChange={(e) => { setId(e.target.value); const p = AVERY_PRESETS.find((x) => x.id === e.target.value); if (p) setUse(p.use); }}>
            {AVERY_PRESETS.map((p) => <option key={p.id} value={p.id}>Avery {p.product} — {p.name}</option>)}
            <option value="custom">Custom — enter my package measurements</option>
          </select>
        </label>
        <label className="text-sm">Design type
          <select aria-label="Design type" className="mt-1 block h-9 rounded-md border bg-background px-2" value={use} onChange={(e) => setUse(e.target.value as Use)}>
            <option value="qr-label">Small QR label</option><option value="sticker">Vehicle sticker</option><option value="addendum">Window addendum</option>
          </select>
        </label>
        <Button disabled={!canEdit || errors.length > 0} onClick={() => onApply(designPreset(use, preset.labelW, preset.labelH), presetLayout(preset), `Avery ${preset.product}`)}>Start design on this sheet</Button>
      </div>
      {id === 'custom' && <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">{field('labelW', 'Label width (mm)')}{field('labelH', 'Label height (mm)')}{field('columns', 'Columns')}{field('rows', 'Rows')}{field('marginX', 'Left margin (mm)')}{field('marginY', 'Top margin (mm)')}{field('pitchX', 'Horizontal pitch (mm)')}{field('pitchY', 'Vertical pitch (mm)')}</div>}
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground md:grid-cols-4">
        <div><dt className="inline">Label: </dt><dd className="inline">{f(preset.labelW)} × {f(preset.labelH)}</dd></div>
        <div><dt className="inline">Grid: </dt><dd className="inline">{preset.columns} × {preset.rows} · Letter portrait</dd></div>
        <div><dt className="inline">Margins L/T: </dt><dd className="inline">{f(preset.marginX)} / {f(preset.marginY)}</dd></div>
        <div><dt className="inline">Pitch H/V: </dt><dd className="inline">{f(preset.pitchX)} / {f(preset.pitchY)}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-warning-foreground">Specs follow Avery's published templates but must be confirmed against your package. Print the calibration sheet on plain paper before using label stock.</p>
      {errors.map((e) => <p key={e} className="text-xs text-destructive">{e}</p>)}
    </section>
  );
}
