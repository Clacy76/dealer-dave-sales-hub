import { describe, expect, it } from 'vitest';
import { vehicleFeedPhotos } from './vehicle-feed-photos';
const base = { dealership_id: '9a8a1f4c-9214-4462-a0f4-74ce194f03f6', status: 'available', public_visible: false, missing_since: null, source_photo_urls: ['https://assets.cai-media-management.com/front.jpg', 'https://assets.cai-media-management.com/rear.jpg'] };
describe('Richardson CSV photos on printed QR pages', () => {
  it('keeps the main photo and all provider images in order without enabling customer display', () => {
    expect(vehicleFeedPhotos(base)).toEqual(base.source_photo_urls);
    expect(base.public_visible).toBe(false);
  });
  it('does not authorize another dealership', () => {
    expect(vehicleFeedPhotos({ ...base, dealership_id: '18e41ad9-fe06-407b-9533-d02c7c1830b9' })).toEqual([]);
  });
  it.each(['sold', 'hidden', 'archived'])('does not show %s vehicle photos', status => {
    expect(vehicleFeedPhotos({ ...base, status })).toEqual([]);
  });
  it('does not show photos for vehicles missing from inventory', () => {
    expect(vehicleFeedPhotos({ ...base, missing_since: '2026-12-10' })).toEqual([]);
  });
  it('rejects unsafe URLs and deduplicates without rearranging', () => {
    expect(vehicleFeedPhotos({ ...base, source_photo_urls: ['http://images.example.com/first.jpg', 'https://images.example.com/first.jpg', 'javascript:alert(1)', 'https://127.0.0.1/private', 'https://images.example.com/second.jpg'] })).toEqual(['https://images.example.com/first.jpg', 'https://images.example.com/second.jpg']);
  });
  it('handles absent photo metadata without inventing pictures', () => {
    expect(vehicleFeedPhotos({ ...base, source_photo_urls: null })).toEqual([]);
  });
});