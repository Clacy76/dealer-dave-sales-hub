/** UI write intent only; server/database rules remain the assignment authority. */
export function assignmentPatch(current: string | null, selected: string | null): { assigned_rep?: string | null } {
  const next = selected?.trim() || null;
  return current === next ? {} : { assigned_rep: next };
}

export function cardQrReady(card: { active: boolean; assigned_rep?: string | null }): boolean {
  return card.active && Boolean(card.assigned_rep);
}