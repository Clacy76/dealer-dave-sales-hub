// Chicago is UTC−6 on November 30, 2026. Exclusive end preserves the entire last second.
export const BLACK_FRIDAY_END = Date.parse('2026-12-01T06:00:00.000Z');
export const BLACK_FRIDAY_SETUP_DISCOUNT = 0.5;
export function blackFridayActive(now = Date.now()) {
  return Number.isFinite(now) && now < BLACK_FRIDAY_END;
}
export const BLACK_FRIDAY_INQUIRY = 'https://dealeriq.co/contact?utm_source=dealeriq_platform&utm_medium=homepage&utm_campaign=black_friday_2026';