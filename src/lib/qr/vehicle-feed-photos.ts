import { parseSourcePhotoUrls } from '@/lib/inventory/source-photos';

// Owner requested CSV photos on Richardson's printed vehicle pages. This is
// not customer-display approval and does not expose private uploaded photos.
const RICHARDSON = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6';
export function vehicleFeedPhotos(vehicle: Record<string, unknown>): string[] {
  if (vehicle['dealership_id'] !== RICHARDSON || vehicle['status'] !== 'available' || vehicle['missing_since']) return [];
  const source = vehicle['source_photo_urls'];
  if (!Array.isArray(source)) return [];
  return parseSourcePhotoUrls(JSON.stringify(source)).urls;
}