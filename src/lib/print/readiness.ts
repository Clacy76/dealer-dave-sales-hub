import { productionReady, validateDesign, validateLayout, type Connection, type Layout, type Template } from './model';
import { isVehicleSticker, stablePrintJson } from './vehicle-sticker';

type Destination = Parameters<typeof productionReady>[1];
export function samePublishedDesign(config: Template, version: { state: string; config: unknown } | null): boolean {
  if (!version || version.state !== 'published') return false;
  const { sheet: _sheet, ...saved } = version.config as Template & { sheet?: Layout };
  const { sheet: _currentSheet, ...current } = config as Template & { sheet?: Layout };
  return stablePrintJson(saved) === stablePrintJson(current);
}

export function stickerBlockers(input: { dealer: string; config: Template; layout: Layout; version: { state: string; config: unknown } | null; connection: (Connection & { general_url?: string | null; general_verified_at?: string | null }) | null; selected: string[]; destinations: NonNullable<Destination & { vehicle_id: string }>[]; editable: boolean; loading?: boolean; readError?: boolean }): { message: string; setup: 'templates' | 'connection' | null }[] {
  const { dealer, config, layout, version, connection, selected, destinations } = input;
  const blockers: { message: string; setup: 'templates' | 'connection' | null }[] = [];
  if (input.loading) blockers.push({ message: 'Loading saved designs and verified QR links…', setup: null });
  if (input.readError) blockers.push({ message: 'Saved print setup could not be read. Refresh this page or ask a manager to check access.', setup: null });
  if (!input.editable) blockers.push({ message: 'Inventory / Printing permission is required. Ask your dealership manager.', setup: null });
  if (!isVehicleSticker(config) && !samePublishedDesign(config, version)) blockers.push({ message: version?.state === 'draft' ? 'The selected design is a draft. Select a published design for this size, or ask a manager to publish it in Design studio.' : 'This size has no selected published design, or the design has unsaved changes. A manager must publish the matching design in Design studio.', setup: 'templates' });
  if (config.kind === 'sign') {
    if (!connection?.general_url || !connection.general_verified_at) blockers.push({ message: 'The general D.A.I.V.E. link is not verified. A manager must confirm it in DealerIQ connection.', setup: 'connection' });
  } else {
    if (!selected.length) blockers.push({ message: 'Select vehicles to preview and print stickers.', setup: null });
    if (selected.length > 500) blockers.push({ message: 'Select no more than 500 vehicles per batch.', setup: null });
    if (!connection) blockers.push({ message: 'No trusted DealerIQ connection is saved for this dealership. A manager must configure the approved source and exact vehicle URL pattern.', setup: 'connection' });
    const missing = selected.filter(id => !productionReady(connection, destinations.find(d => d.vehicle_id === id), dealer));
    if (missing.length) blockers.push({ message: `${missing.length} selected vehicle(s) need an exact verified QR destination. A manager must confirm their mappings in DealerIQ connection. A permanent vehicle token alone does not satisfy this print portal’s approval checks.`, setup: 'connection' });
  }
  for (const message of [...validateDesign(config), ...validateLayout(layout, config)]) blockers.push({ message, setup: 'templates' });
  return blockers;
}