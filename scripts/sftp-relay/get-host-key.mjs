#!/usr/bin/env node
/**
 * Prints the SHA-256 host key digest expected by preview-policy.json (hostKeySha256).
 * Usage: node get-host-key.mjs <host-or-ip> [port]
 * Does not send or print any password.
 */
import SftpClient from "ssh2-sftp-client";

const host = process.argv[2];
const port = Number(process.argv[3] || 22);
if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("Usage: node get-host-key.mjs <host-or-ip> [port]");
  process.exit(1);
}

const client = new SftpClient();
let digest = "";
try {
  await client.connect({
    host,
    port,
    username: "hostkey-probe",
    password: "hostkey-probe",
    readyTimeout: 15000,
    hostHash: "sha256",
    hostVerifier: (hash) => {
      digest = typeof hash === "string" ? hash.toLowerCase() : Buffer.from(hash).toString("hex");
      return false;
    },
  });
} catch {
  // Expected: auth fails after host key is captured, or verifier rejects.
}
try { await client.end(); } catch { /* ignore */ }

if (!/^[a-f0-9]{64}$/.test(digest)) {
  console.error("Could not read a SHA-256 host key from", `${host}:${port}`);
  process.exit(2);
}
console.log(digest);
console.error(`Paste into preview-policy.json → hostKeySha256 for ${host}:${port}`);
