import { describe, it, expect } from 'vitest';
import { makeOptions, modelOptions, filterBatch, constrainSelection, stickerPickerVehicles } from './batch-filter';
const vs = [
  { id: '1', make: 'Mercedes-Benz', model: 'S 550', stock_number: 'B20' },
  { id: '2', make: ' mercedes-benz ', model: 'C 300', stock_number: 'A9' },
  { id: '3', make: 'MERCEDES-BENZ', model: 'S  550', stock_number: 'A10' },
  { id: '4', make: 'BMW', model: 'M2', stock_number: 'Z1' },
];
describe('sticker batch filter', () => {
  it('dedupes makes across case/whitespace', () => { expect(makeOptions(vs).map(o => o.value)).toEqual(['bmw', 'mercedes-benz']); });
  it('models depend on make', () => { expect(modelOptions(vs, 'mercedes-benz').map(o => o.value)).toEqual(['c 300', 's 550']); expect(modelOptions(vs, '')).toEqual([]); });
  it('sorts by make, model, then stock', () => { expect(filterBatch(vs, { make: 'mercedes-benz', model: '' }).map(v => v.id)).toEqual(['2', '3', '1']); });
  it('narrows to one model and can return zero', () => { expect(filterBatch(vs, { make: 'mercedes-benz', model: 's 550' }).map(v => v.id)).toEqual(['3', '1']); expect(filterBatch(vs, { make: 'bmw', model: 's 550' })).toEqual([]); });
  it('drops hidden selections', () => { expect(constrainSelection(filterBatch(vs, { make: 'bmw', model: '' }), ['1', '4'])).toEqual(['4']); });
});
describe('saved inventory sticker selection', () => {
  const inventory = Array.from({length:305}, (_,i) => ({id:String(i),make:i<200?'Volkswagen':'Toyota',model:i<200?'Jetta':'Camry',stock_number:String(i),status:'available',public_visible:false}));
  it('allows all 305 saved vehicles to be selected without enabling customer display', () => {
    const matching=stickerPickerVehicles(inventory,[],'all');
    expect(matching).toHaveLength(305);
    expect(constrainSelection(matching,matching.map(v=>v.id))).toHaveLength(305);
    expect(inventory.every(v=>v.public_visible===false)).toBe(true);
  });
  it('make and model search includes nonpublic saved inventory', () => {
    expect(filterBatch(stickerPickerVehicles(inventory,[],'all'),{make:'volkswagen',model:'jetta'})).toHaveLength(200);
    expect(filterBatch(stickerPickerVehicles(inventory,[],'all'),{make:'toyota',model:'camry',search:'304'}).map(v=>v.id)).toEqual(['304']);
  });
  it('keeps public history filters separate from all saved inventory selection', () => {
    const visible={...inventory[0],id:'public',make:'Honda',model:'Accord',status:'available',public_visible:true};
    const queue=[{vehicle_id:'public',arrival_at:null,generated_at:null,printed_at:null}];
    expect(stickerPickerVehicles([...inventory,visible],queue,'needs').map(v=>v.id)).toEqual(['public']);
  });
});
