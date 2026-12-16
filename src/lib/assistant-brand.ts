/** Presentation only: legacy default spellings are aliases, never rename dealer personas or stored identifiers. */
export const ASSISTANT_NAME = 'D.A.V.E.';
export const ASSISTANT_DESCRIPTION = 'Dealership Automotive Virtual Expert';
export function assistantDisplayName(configured?: string | null): string {
  const name = configured?.trim();
  return !name || /^(?:dave|daive|d\.a\.v\.e\.?|d\.a\.i\.v\.e\.?)$/i.test(name) ? ASSISTANT_NAME : name;
}/** Retired spelling in saved wording (stickers, signs) is shown and printed with the current name; stored rows stay untouched. */
export const currentAssistantText = (text: string): string => text.replace(/D\.A\.I\.V\.E\.?/g, ASSISTANT_NAME);
