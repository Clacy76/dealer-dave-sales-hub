// Presentation only: these verified setup accounts retain all existing authorization.
const SETUP_ACCOUNT_IDS = new Set([
  "4a508e6d-3ed0-4925-aeb5-a5e884668d4f", // Curtis Lacy
  "75af459b-d9f4-4e31-9488-f2d699ebc515", // Will
]);

export const isFeaturedOnSalesBoard = (userId: string) => !SETUP_ACCOUNT_IDS.has(userId);