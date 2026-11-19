/** Verified existing sign identity; presentation only, never authorization or a new QR mapping. */
export function isRichardsonShowroom(token: string): boolean {
  return token === '7bd96accc2b58761d213940d0c0f29ac';
}
export const RICHARDSON_WORDMARK = 'Clay Cooley Volkswagen of Richardson';