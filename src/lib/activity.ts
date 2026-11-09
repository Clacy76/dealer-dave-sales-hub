/** Turns audit action keys like "paperwork.sim_send" into readable text. */
export const activityLabel = (action: string) => {
  const s = action.replace(/[._]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const activityGroup = (action: string) => action.split(/[._]/)[0] ?? action;
export const PAGE_SIZE = 25;
export const pageRange = (page: number) => { const p = Math.max(0, Math.floor(page)); return [p * PAGE_SIZE, p * PAGE_SIZE + PAGE_SIZE - 1] as const; };
