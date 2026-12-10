import { Writable } from "node:stream";
import { lookup } from "node:dns/promises";
import { createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";
import ipaddr from "ipaddr.js";
import { pickFile, MAX_BYTES } from "./lib.mjs";

export function signature(secret, domain, id, body) {
  return createHmac("sha256", secret).update(`${domain}.${id}.${body}`).digest("hex");
}

export function sameSignature(actual, expected) {
  return typeof actual === "string" && /^[a-f0-9]{64}$/.test(actual) && timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}

/** Deployment policy is per source AND dealership; request settings cannot widen it. */
export function requirePreviewPolicy(request, policies) {
  const policy = policies.find(p => p.sourceId === request.sourceId && p.dealershipId === request.dealershipId);
  if (!policy || !/^[a-f0-9]{64}$/.test(policy.hostKeySha256 || "")) throw new Error("SFTP source or server host key has not been approved");
  for (const key of ["host", "port", "username", "remoteDir", "filePattern", "matchKeyword"]) {
    if (request[key] !== policy[key]) throw new Error("Saved SFTP settings do not match the approved source policy");
  }
  if (!Array.isArray(policy.allowedIps) || !policy.allowedIps.length) throw new Error("SFTP destination addresses have not been approved");
  return policy;
}

export async function pinnedDestination(policy, resolve = lookup) {
  const addresses = await resolve(policy.host, { all: true });
  if (!addresses.length || addresses.some(({ address }) => !ipaddr.isValid(address) || ipaddr.process(address).range() !== "unicast" || !policy.allowedIps.includes(address))) {
    throw new Error("SFTP destination address is not approved or is not public");
  }
  return addresses[0].address;
}

/** Lists and reads only; never posts to the importer or writes to the SFTP server. */
export async function fetchPreview(request, policies, createClient, resolve = lookup, pause = ms => new Promise(r => setTimeout(r, ms))) {
  const policy = requirePreviewPolicy(request, policies);
  const address = await pinnedDestination(policy, resolve);
  if (typeof request.password !== "string" || !request.password || request.password.length > 4000) throw new Error("A saved SFTP password is required");
  const client = createClient();
  try {
    await client.connect({ host: address, port: policy.port, username: policy.username, password: request.password, readyTimeout: 15000,
      hostHash: "sha256", hostVerifier: hash => sameSignature(hash, policy.hostKeySha256) });
    const root = await client.realPath(policy.remoteDir);
    const files = await client.list(root);
    if (files.length > 10000) throw new Error("SFTP directory has too many entries for a preview");
    const file = pickFile(files.filter(f => f.type === "-" && !/[\\/\u0000-\u001f]/.test(f.name) && f.name !== "." && f.name !== ".."), policy);
    if (!file) throw new Error("No matching inventory file was found in the saved folder");
    if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_BYTES) throw new Error("Inventory preview file must be between 1 byte and 15 MB");
    const remote = path.posix.join(root, file.name);
    if (await client.realPath(remote) !== remote) throw new Error("SFTP file resolves outside the approved folder");
    const before = await client.stat(remote);
    await pause(2000);
    const stable = await client.stat(remote);
    if (before.size !== file.size || before.modifyTime !== file.modifyTime || stable.size !== before.size || stable.modifyTime !== before.modifyTime) throw new Error("Inventory file is still changing; try again after the upload finishes");
    const chunks = []; let bytes = 0;
    const sink = new Writable({ write(chunk, _encoding, done) {
      bytes += chunk.length;
      if (bytes > MAX_BYTES || bytes > file.size) return done(new Error("Inventory file exceeded its expected size"));
      chunks.push(Buffer.from(chunk)); done();
    } });
    await client.get(remote, sink);
    const after = await client.stat(remote);
    if (bytes !== file.size || after.size !== stable.size || after.modifyTime !== stable.modifyTime) throw new Error("Inventory file changed during the download; try again");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
    return { text, fileName: file.name, bytes, modifiedAt: file.modifyTime };
  } finally { await client.end().catch(() => {}); }
}