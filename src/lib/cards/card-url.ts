// Printed customer cards must not depend on a preview login or a temporary preview hostname.
export function businessCardUrl(token: string) {
  return `https://newlook.dealeriq.co/card/${token}`;
}