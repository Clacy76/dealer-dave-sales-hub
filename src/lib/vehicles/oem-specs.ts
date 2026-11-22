/** Reviewed manufacturer documents, not a live build-sheet integration. Never infer installed options. */
export type OemFact = { field: string; value: string; unit: string; configuration: string; source: string; url: string; quote: string; reviewed: string; scope: 'model_configuration'; match: 'configuration_reference' | 'needs_confirmation' };
export type OemIdentity = { year: string; make: string; model: string; series?: string | undefined; trim?: string | undefined; engineCode?: string | undefined; displacement?: string | undefined; cylinders?: string | undefined; drivetrain?: string | undefined };
export const GM_ENGINE_SOURCE = 'https://gm-techlink.com/wp-content/uploads/2018/09/GM_TechLink_16_Mid-August_2018.pdf';
export const VW_2025_SOURCE = 'https://media.vw.com/assets/documents/original/17907-2025JettaTechnicalSpecs.pdf';
export const VW_2026_SOURCE = 'https://media.vw.com/assets/applications/original/19975-2026-jetta-technical-specs-final-updated-fuel-tank.pdf';
export const SILVERADO_MANUAL = 'https://www.chevrolet.com/ownercenter/content/dam/gmownercenter/gmna/dynamic/manuals/2019/Chevrolet/silverado-1500/2019-chevrolet-silverado-1500-owners-manual.pdf';
const reviewed = '2026-11-22';
export function oemSpecs(v: OemIdentity): OemFact[] {
  const facts: OemFact[] = [];
  const add = (field: string, value: string, unit: string, configuration: string, source: string, url: string, quote: string, match: OemFact['match']) => facts.push({field,value,unit,configuration,source,url,quote,reviewed,scope:'model_configuration',match});
  if (v.year === '2019' && /^chevrolet$/i.test(v.make) && (/^silverado 1500$/i.test(v.model) || (/^silverado$/i.test(v.model) && v.series === '1500'))) {
    for (const engine of [{code:'L84',liters:5.3,hp:'355',torque:'383'},{code:'L87',liters:6.2,hp:'420',torque:'460'}]) {
      if (v.engineCode && !new RegExp(`\\b${engine.code}\\b`, 'i').test(v.engineCode)) continue;
      if (v.displacement && (!Number.isFinite(Number(v.displacement)) || Math.abs(Number(v.displacement)-engine.liters)>0.15)) continue;
      if (v.cylinders && Number(v.cylinders)!==8) continue;
      const config = `2019 all-new Silverado 1500 ${engine.liters}L V8 (${engine.code})`;
      // Even a matching engine code is a configuration reference, not proof of fitted optional packages.
      const match = v.engineCode ? 'configuration_reference' : 'needs_confirmation';
      const quote = 'the 5.3L V8 has a power output of 355 horsepower and 383 lb.-ft. of torque and the 6.2L V8 develops 420 horsepower and 460 lb.-ft. of torque';
      add('Horsepower',engine.hp,'hp',config,'GM Customer Care and Aftersales — TechLink',GM_ENGINE_SOURCE,quote,match);
      add('Torque',engine.torque,'lb-ft',config,'GM Customer Care and Aftersales — TechLink',GM_ENGINE_SOURCE,quote,match);
    }
  }
  if (['2025','2026'].includes(v.year) && /^volkswagen$/i.test(v.make) && /^jetta$/i.test(v.model) && !/\bGLI\b/i.test(v.trim ?? '')) {
    if (v.displacement && (!Number.isFinite(Number(v.displacement)) || Math.abs(Number(v.displacement)-1.5)>0.1)) return [];
    if (v.cylinders && Number(v.cylinders)!==4) return [];
    if (v.drivetrain && !/front|FWD|4x2/i.test(v.drivetrain)) return [];
    const url = v.year === '2025' ? VW_2025_SOURCE : VW_2026_SOURCE;
    const config = `${v.year} US Jetta 1.5T (not GLI)`;
    const match = v.displacement && v.cylinders ? 'configuration_reference' : 'needs_confirmation';
    const source = `Volkswagen ${v.year} Jetta Technical Specifications`;
    for (const [field,value,unit,quote] of [
      ['Horsepower','158','hp at 5,500 rpm','Horsepower (SAE) @ rpm | 158 @ 5500'],
      ['Torque','184','lb-ft at 1,750 rpm','Maximum Torque, lb-ft @ rpm | 184 @ 1750'],
      ['Drivetrain','Front-wheel drive','','Front-wheel drive'],
      ['Transmission','8-speed automatic','','Automatic; Transmission Gear Ratios:1 1st through 8th'],
      ['Seats','5','seats','Seating Capacity | 5'],
      ['Passenger volume','94.7','cu ft','Passenger Volume | 94.7 cu ft'],
      ['Trunk volume','14.1','cu ft','Trunk Volume | 14.1 cu ft'],
      ['Wheelbase','105.7','in','Wheelbase (in/mm) | 105.7/2686'],
      ['Fuel tank',v.year === '2025' ? '13.2' : '12.8','US gal',v.year === '2025' ? 'Fuel Tank | 13.2 gal 50 L' : 'Fuel Tank | 12.8 gal | 48.5 L'],
    ]) { if (field && value !== undefined && unit !== undefined && quote) add(field,value,unit,config,source,url,quote,match); }
  }
  return facts;
}
