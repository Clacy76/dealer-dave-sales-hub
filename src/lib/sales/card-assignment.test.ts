import { describe, expect, it } from 'vitest';
import { assignmentPatch, cardQrReady } from './card-assignment';

describe('Sales card readiness and assignment intent', () => {
  it('stage-only saves do not send an assignment change for the existing admin', () => {
    expect(assignmentPatch('admin-id', 'admin-id')).toEqual({});
  });
  it('explicit unassignment sends null, while an already unassigned lead stays unchanged', () => {
    expect(assignmentPatch('admin-id', '')).toEqual({ assigned_rep: null });
    expect(assignmentPatch(null, '')).toEqual({});
  });
  it('only a deliberate different rep selection sends a reassignment', () => {
    expect(assignmentPatch('admin-id', 'rep-id')).toEqual({ assigned_rep: 'rep-id' });
  });
  it('off cards never promise a ready QR, even after a rep link', () => {
    expect(cardQrReady({ active: false, assigned_rep: 'rep-id' })).toBe(false);
  });
  it('unassigned cards never promise a ready QR', () => {
    expect(cardQrReady({ active: true, assigned_rep: null })).toBe(false);
  });
  it('active assigned cards are ready', () => {
    expect(cardQrReady({ active: true, assigned_rep: 'rep-id' })).toBe(true);
  });
});