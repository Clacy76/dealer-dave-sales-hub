import { describe, expect, it } from 'vitest';
import { verifyPhotoSource } from './photo-source';
const headers = ['DealerId','VIN','Stock #','Photo Url List'];
const vins = ['1HGCM82633A004352','1HGCM82633A004353','1HGCM82633A004354'];
const vehicles = vins.map((vin,n) => ({ id: String(n), vin, stock_number: `S${n}`, status: 'available' }));
const csv = (host='images.dealersync.com') => [headers.join(','), ...vins.map((vin,n) => `HiLineMotors,${vin},S${n},https://${host}/${n}.jpg`)].join('\n');
describe('photo-only received source proof', () => {
  it('proves three VIN and stock matched covers without source URLs in durable proof', async () => {
    const proof = await verifyPhotoSource(csv(),headers,vehicles);
    expect(proof.matched).toBe(3); expect(proof.photoItems).toHaveLength(3);
    expect(proof.photoItems[0]?.vin).toBe(vins[0]);
    expect(JSON.stringify(proof)).not.toContain('https://');
  });
  it('holds absent and unmatched identities for review without blind deletion', async () => {
    const proof = await verifyPhotoSource(csv(),headers,[...vehicles.slice(0,2),{id:'2',status:'available',vin:'1HGCM82633A004355',stock_number:'OTHER'}]);
    expect(proof.unmatched).toBe(1); expect(proof.absent).toBe(1); expect(proof.matched).toBe(2);
  });
  it('rejects mixed dealership bytes', async () => { await expect(verifyPhotoSource(csv().replace('HiLineMotors','OtherDealer'),headers,vehicles)).rejects.toThrow(); });
  it('rejects stock mismatch despite a valid VIN', async () => { await expect(verifyPhotoSource(csv(),headers,[{id:'0',status:'available',vin:'1HGCM82633A004352',stock_number:'WRONG'},...vehicles.slice(1)])).rejects.toThrow(); });
  it('rejects unapproved photo hosts', async () => { await expect(verifyPhotoSource(csv('example.com'),headers,vehicles)).rejects.toThrow(); });
  it('requires exact saved headers', async () => { await expect(verifyPhotoSource(csv(),[...headers].reverse(),vehicles)).rejects.toThrow(); });
});