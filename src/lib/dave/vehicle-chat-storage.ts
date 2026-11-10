const KEY = "dealeriq.vehicleChats";
/** Device list of submitted chat secrets, used only to link chats to a verified account with the same email. */
export function rememberChatSecret(secret: string) {
  try { const list = readChatSecrets().filter((s) => s !== secret); list.unshift(secret); localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50))); } catch { /* storage unavailable */ }
}
export function readChatSecrets(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s)) : []; } catch { return []; }
}
