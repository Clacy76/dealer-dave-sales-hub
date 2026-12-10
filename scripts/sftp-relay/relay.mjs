#!/usr/bin/env node
/**
 * DealerIQ SFTP relay. Runs OUTSIDE the app (any server with Node 18+).
 * For each configured dealership feed: connect to its SFTP, pick the newest matching file,
 * wait until it stops changing, then send the raw bytes, signed, to that feed's own endpoint.
 * It never writes to the SFTP server and never touches inventory directly.
 * The app only accepts deliveries for owner-approved, active feeds while live imports are on.
 */
import { readFile, writeFile } from "node:fs/promises";
import SftpClient from "ssh2-sftp-client";
import { pickFile, sign, deliveryId, contentType, MAX_BYTES } from "./lib.mjs";

const CONFIG = process.env.RELAY_CONFIG || new URL("./config.json", import.meta.url).pathname;
const STATE = process.env.RELAY_STATE || new URL("./state.json", import.meta.url).pathname;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (src, msg) => console.log(`${new Date().toISOString()} [${src.label || src.sourceId}] ${msg}`);

async function loadJson(path, fallback) { try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; } }

async function runSource(src, appUrl, state) {
  if (!/^[0-9a-f-]{36}$/.test(src.sourceId)) throw new Error("sourceId must be the feed id shown in DealerIQ");
  const secret = process.env[src.signingSecretEnv];
  const password = src.passwordEnv ? process.env[src.passwordEnv] : undefined;
  if (!secret) throw new Error(`Missing env ${src.signingSecretEnv}`);
  const sftp = new SftpClient();
  try {
    await sftp.connect({
      host: src.host, port: src.port || 22, username: src.username, password,
      privateKey: src.privateKeyPath ? await readFile(src.privateKeyPath) : undefined,
      readyTimeout: 20000,
    });
    const dir = src.remoteDir || "/";
    const file = pickFile(await sftp.list(dir), src);
    if (!file) return log(src, "no matching file");
    const path = `${dir.replace(/\/$/, "")}/${file.name}`;
    const prev = state[src.sourceId];
    if (prev && prev.name === file.name && prev.modifyTime === file.modifyTime && prev.size === file.size && prev.sent) return log(src, `unchanged: ${file.name}`);
    if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 15 MB`);
    await sleep(30000); // let an in-progress upload finish
    const again = await sftp.stat(path);
    if (again.size !== file.size || again.modifyTime !== file.modifyTime) return log(src, `still changing, will retry next run: ${file.name}`);
    const body = (await sftp.get(path)).toString("utf8");
    const ts = String(Math.floor(Date.now() / 1000));
    const res = await fetch(`${appUrl.replace(/\/$/, "")}/api/public/feeds/${src.sourceId}`, {
      method: "POST",
      headers: {
        "content-type": contentType(file.name),
        "x-dealeriq-timestamp": ts,
        "x-dealeriq-signature": `sha256=${sign(secret, ts, body)}`,
        "x-dealeriq-delivery": deliveryId(src.sourceId, body),
        "x-dealeriq-source-modified": String(Math.floor(file.modifyTime / 1000)),
      },
      body,
    });
    const text = await res.text();
    const sent = res.status === 200 || res.status === 202;
    state[src.sourceId] = { name: file.name, modifyTime: file.modifyTime, size: file.size, sent, status: res.status, at: new Date().toISOString() };
    log(src, `${file.name} -> HTTP ${res.status} ${text.slice(0, 200)}`);
  } finally { await sftp.end().catch(() => {}); }
}

const cfg = await loadJson(CONFIG, null);
if (!cfg?.appUrl || !Array.isArray(cfg.sources)) { console.error("config.json needs appUrl and sources[]"); process.exit(2); }
const state = await loadJson(STATE, {});
let failed = 0;
for (const src of cfg.sources) {
  try { await runSource(src, cfg.appUrl, state); } catch (e) { failed++; log(src, `ERROR ${e.message}`); }
}
await writeFile(STATE, JSON.stringify(state, null, 2));
process.exit(failed ? 1 : 0);
