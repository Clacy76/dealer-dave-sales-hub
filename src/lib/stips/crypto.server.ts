// AES-256-GCM envelope for stip files. Key comes from STIP_ENCRYPTION_KEY (server-only). Layout: 12-byte IV | ciphertext+tag.
async function key() {
  const secret = process.env["STIP_ENCRYPTION_KEY"];
  if (!secret) throw new Error("Document encryption is not configured.");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function encryptBytes(data: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), data as Uint8Array<ArrayBuffer>));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
export async function decryptBytes(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, await key(), data.slice(12)));
}
