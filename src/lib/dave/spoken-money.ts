const EN_SMALL = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const EN_TENS = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const ES_SMALL = ['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve','veinte','veintiuno','veintidós','veintitrés','veinticuatro','veinticinco','veintiséis','veintisiete','veintiocho','veintinueve'];
const ES_TENS = ['','','','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];
const ES_HUNDREDS = ['','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos'];
function words(n: number, es: boolean): string {
  if (n >= 1_000_000) return `${words(Math.floor(n/1_000_000),es)} ${es ? n < 2_000_000 ? 'millón' : 'millones' : 'million'}${n%1_000_000 ? ' '+words(n%1_000_000,es) : ''}`;
  if (n >= 1000) return `${es && n < 2000 ? '' : words(Math.floor(n/1000),es)+' '}${es ? 'mil' : 'thousand'}${n%1000 ? ' '+words(n%1000,es) : ''}`;
  if (n >= 100) return `${es ? n === 100 ? 'cien' : ES_HUNDREDS[Math.floor(n/100)] : words(Math.floor(n/100),false)+' hundred'}${n%100 ? ' '+words(n%100,es) : ''}`;
  if (es) return n < 30 ? ES_SMALL[n] ?? '' : `${ES_TENS[Math.floor(n/10)]}${n%10 ? ' y '+words(n%10,true) : ''}`;
  return n < 20 ? EN_SMALL[n] ?? '' : `${EN_TENS[Math.floor(n/10)]}${n%10 ? '-'+words(n%10,false) : ''}`;
}
/** Explicit dollar/cents speech, without changing the visible or saved financial numbers. */
export function spokenMoney(text: string, language: 'en' | 'es') {
  const es = language === 'es';
  return text.replace(/\$\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?/g, (original, whole: string, fraction: string | undefined) => {
    const dollars = Number(whole.replaceAll(',','')); if (!Number.isFinite(dollars) || dollars >= 1_000_000_000) return original;
    const cents = Number(fraction ?? 0);
    return `${words(dollars,es)} ${es ? 'dólares' : 'dollars'}${cents ? `${es ? ' con ' : ' and '}${words(cents,es)} ${es ? 'centavos' : 'cents'}` : ''}`;
  });
}