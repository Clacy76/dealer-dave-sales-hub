type VisibleTurn = { role: string; body: string };
/** Only the current rendered conversation; never fetches stored or staff-only messages. */
export function hasShopperExchange(turns: readonly VisibleTurn[]) {
  const customer = turns.findIndex(turn => turn.role === 'customer' && turn.body.trim());
  return customer >= 0 && turns.slice(customer + 1).some(turn => turn.role === 'dave' && turn.body.trim());
}
export function shopperTranscript(turns: readonly VisibleTurn[], vehicle: string, language: 'en' | 'es') {
  return ['D.A.I.V.E. — ' + vehicle, ...turns.filter(turn => (turn.role === 'customer' || turn.role === 'dave') && turn.body.trim())
    .map(turn => `${turn.role === 'dave' ? 'D.A.I.V.E.' : language === 'es' ? 'Usted' : 'You'}: ${turn.body}`)].join('\n\n');
}
/** Synchronous generation retains phone user activation; iOS offers Save to Files in the share sheet. */
export async function downloadShopperTranscript(text: string) {
  const filename = 'DAIVE-transcript.txt';
  const file = new File([text], filename, { type: 'text/plain;charset=utf-8' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'D.A.I.V.E.' }); return; }
    catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}