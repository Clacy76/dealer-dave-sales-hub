import { describe, expect, it } from 'vitest';
import { CHEVROLET_CHART_SOURCE, CHEVROLET_TRAILERING_SOURCE, TEXAS_TAX_SOURCE, vehicleGuidance, texasPriceSubtotal } from './vehicle-guidance';
import { spokenMoney } from './spoken-money';
import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
export const silveradoFixture: PublicVehicleView = {title:'2019 Chevrolet Silverado 1500',trim:'RST',vin:'3GCUYEED9KG199745',stock:'199745',mileage:84036,price:26998,msrp:null,color:'Northsky Blue Metallic',interior:null,condition:'used',available:true,specs:['5.3L 8 Cylinders'],options:[],photos:[]};
const customer = (body: string) => ({role:'customer',body});
describe('direct live retail pricing', () => {
  const atlas = { ...silveradoFixture, title: '2024 Volkswagen Atlas', trim: '2.0T SEL Premium R-Line', price: 31665 };
  it.each(["What's the price on this one?", 'How much is this one?', 'Pricing?', 'What does this car cost?'])('quotes this Atlas exact price for %s', question => {
    expect(vehicleGuidance([customer(question)], atlas, null)).toContain('$31,665');
  });
  it('reads changed pricing rather than a previous reply', () => {
    const messages = [{ role: 'dave', body: 'The listed price is $31,665.' }, customer('What is the price now?')];
    expect(vehicleGuidance(messages, { ...atlas, price: 30995 }, null)).toContain('$30,995');
    expect(vehicleGuidance(messages, { ...atlas, price: 30995 }, null)).not.toContain('$31,665');
  });
  it('never borrows a price for the second Atlas with no saved price', () => {
    expect(vehicleGuidance([customer('Price?')], { ...atlas, price: null }, null)).not.toContain('$');
  });
  it('answers retail questions in Spanish', () => {
    expect(vehicleGuidance([customer('¿Cuál es el precio?')], atlas, null, 'es')).toContain('$31,665');
  });
  it.each(['What is my monthly payment?', 'What is the price of the warranty?', 'How much is the down payment?', 'What are the tax and fees?'])('does not substitute retail price for %s', question => {
    expect(vehicleGuidance([customer(question)], atlas, null)).toBeNull();
  });
});
describe('public Silverado guidance', () => {
  it('uses $26,998 and asks registration location before choosing tax', () => {
    const answer=vehicleGuidance([customer('What is the out the door price?')],silveradoFixture,null);
    expect(answer).toContain('$26,998');expect(answer).toContain('registration ZIP and state');expect(answer).not.toContain('6.25%');
  });
  it('calculates 6.25% Texas price-only tax with canonical math, no invented fees', () => {
    const result=texasPriceSubtotal(26998);expect(result.salesTax).toBe(1687.38);expect(result.totalPrice).toBe(28685.38);expect(result.fees).toBe(0);
    const answer=vehicleGuidance([customer('OTD for Texas ZIP 75001')],silveradoFixture,null);
    expect(answer).toContain('$1,687.38');expect(answer).toContain('$28,685.38');expect(answer).toContain('missing, not assumed free');expect(answer).toContain('no trade-in');expect(answer).toContain('not a complete out-the-door');
    expect(TEXAS_TAX_SOURCE).toBe('https://comptroller.texas.gov/taxes/motor-vehicle/sales-use.php');
  });
  it('does not mistake the retail price for a ZIP or infer Texas from ZIP alone', () => {
    expect(vehicleGuidance([customer('OTD on $26,998 in Texas')],silveradoFixture,null)).not.toContain('6.25%');
    const turns=[customer('OTD?'),{role:'dave',body:'What is your registration ZIP and state?'},customer('75001')];
    expect(vehicleGuidance(turns,silveradoFixture,null)).not.toContain('6.25%');
  });
  it('uses saved location across a normal follow-up and rejects a stated non-Texas jurisdiction', () => {
    const turns=[customer('OTD?'),{role:'dave',body:'What is your registration ZIP and state?'},customer('Texas 75001')];
    expect(vehicleGuidance(turns,silveradoFixture,null)).toContain('$28,685.38');
    expect(vehicleGuidance([customer('OTD for California ZIP 90210')],silveradoFixture,null)).not.toContain('6.25%');
    expect(vehicleGuidance([customer('Texas ZIP 75001'),customer('OTD registration in NY ZIP 10001')],silveradoFixture,null)).not.toContain('6.25%');
    expect(vehicleGuidance([customer('California ZIP 90210'),customer('OTD registration now Texas ZIP 75001')],silveradoFixture,null)).toContain('$28,685.38');
  });
  it('never calculates with unavailable or hidden public retail price', () => {
    expect(vehicleGuidance([customer('OTD for Texas ZIP 75001')],{...silveradoFixture,price:null},null)).not.toContain('$');
    expect(vehicleGuidance([customer('OTD for Texas ZIP 75001')],{...silveradoFixture,available:false},null)).not.toContain('$');
  });
  it('provides the manufacturer conditional configurations, not an exact VIN promise or model maximum', () => {
    const answer=vehicleGuidance([customer('How much can it tow?')],silveradoFixture,{source:'NHTSA',verified:{'engine code':'L84','drivetrain':'4WD'},unknown:[]});
    expect(answer).toContain('L84');expect(answer).toContain('9,600 lb');expect(answer).toContain('3.23');expect(answer).toContain('11,400 lb short box');expect(answer).toContain('11,300 lb standard box');expect(answer).toContain('3.42 axle AND Max Trailering');expect(answer).toContain('not confirmed on this VIN');expect(answer).not.toContain('12,200');expect(answer).toContain('driver-door trailering label');
    expect(CHEVROLET_TRAILERING_SOURCE).toContain('chevrolet.com/ownercenter/');expect(CHEVROLET_CHART_SOURCE).toContain('fifthwheelst.com');
  });
  it('does not apply Silverado chart to another vehicle or forget Spanish', () => {
    expect(vehicleGuidance([customer('Towing?')],{...silveradoFixture,title:'2020 Ford F-150'},null)).not.toContain('9,600');
    expect(vehicleGuidance([customer('precio total para Texas ZIP 75001')],silveradoFixture,null,'es')).toContain('$28,685.38');
    expect(vehicleGuidance([customer('capacidad de remolque')],silveradoFixture,null,'es')).toContain('9,600 lb');
  });
  it('does not repeatedly ask for an unavailable trailering label',()=>{
    const turns=[customer('How much can it tow?'),{role:'dave',body:'Can you share the rating on the driver-door trailering label?'},customer("I don't know; I don't have the label")];
    expect(vehicleGuidance(turns,silveradoFixture,null)).toContain('fully loaded weight');expect(vehicleGuidance(turns,silveradoFixture,null)).not.toContain('Can you share');
  });
});
describe('spoken retail price and subtotal', () => {
  it('pronounces the canonical price in full, preserving cents', () => {
    expect(spokenMoney('$26,998','en')).toBe('twenty-six thousand nine hundred ninety-eight dollars');
    expect(spokenMoney('$28,685.38','en')).toBe('twenty-eight thousand six hundred eighty-five dollars and thirty-eight cents');
    expect(spokenMoney('$26,998','es')).toBe('veintiséis mil novecientos noventa y ocho dólares');
  });
});