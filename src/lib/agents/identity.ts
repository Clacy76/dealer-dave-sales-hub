/** Presentation identity only, never an authorization claim. */
export const DEFAULT_ASSISTANT_NAME = 'Your Assistant';
export function assistantDisplayName(value: unknown) {
 if(typeof value !== 'string') return DEFAULT_ASSISTANT_NAME;
 const n=value.trim().replace(/\s+/g,' ');
 return n && n.length<=40 && !/[<>\r\n]/.test(value) && !/^dave$/i.test(n) ? n : DEFAULT_ASSISTANT_NAME;
}
