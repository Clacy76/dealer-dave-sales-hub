import ipaddr from "ipaddr.js";
import { constantTimeEqual } from "./security";
import { pickFile, sftpConfigSchema } from "./sftp";
import { SftpPreviewError } from "./sftp-preview.server";

// Direct, read-only SFTP from the app's server (SSH-2, password login). It lists one folder and reads one file;
// it never writes to the server. Preview and the separately gated scheduled importer share this fetcher.
// Only locally authored messages leave this module.
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_ENTRIES = 10000;

/** The whole remote read is bounded: a stalled channel must fail the run, never hang the worker until it is killed. */
export const FETCH_TIMEOUT_MS = 60_000;

async function withDeadline<T>(ms: number, run: () => Promise<T>, onTimeout: () => Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, no) => { timer = setTimeout(() => no(onTimeout()), ms); });
  try {
    return await Promise.race([run(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

export const DIRECT_MESSAGES = {
  address: "The SFTP host must be a public address. No connection was opened.",
  lookup: "The SFTP host name could not be looked up. Check the saved host. No connection was opened.",
  noAnswer: "The SFTP server did not answer the app's server on the saved port. If the host restricts SFTP by address, that restriction is blocking this connection. No password was sent.",
  changedKey: "This server's identity no longer matches the fingerprint you trusted. No password was sent. Confirm the server with its administrator, then save the host again to trust the new one.",
  login: "The SFTP server refused the saved username or password.",
  subsystem: "Signed in, but this login is not allowed to use SFTP on that server.",
  folder: "Signed in, but the saved folder could not be opened. Check the remote directory.",
  none: "Connected, but no inventory file matched the saved folder, filename pattern and keyword. Check those settings and save before retrying.",
  size: "The matching file is empty or exceeds the 15 MB preview limit.",
  moving: "The file is still uploading. Try again after the upload finishes.",
  changed: "The file changed while being fetched. Try again after the upload finishes.",
  read: "Signed in, but the matching file could not be read.",
  text: "The matching file is not readable text (UTF-8).",
  stalled: "The SFTP server stopped responding while the file was being read. No inventory was changed. Try again.",
} as const;

/** The server's key has not been trusted yet. Carries only its SHA-256 fingerprint; no login was attempted. */
export class SftpHostKeyNeeded extends Error {
  constructor(readonly fingerprint: string) { super("SFTP server identity needs confirmation"); }
}

export type RemoteEntry = { name: string; size: number; modifiedAt: number; file: boolean };
export interface SftpSession {
  realPath(path: string): Promise<string>;
  list(dir: string): Promise<RemoteEntry[]>;
  stat(path: string): Promise<{ size: number; modifiedAt: number }>;
  read(path: string, max: number): Promise<Uint8Array>;
  end(): void;
}
/** password null = identify only: the adapter must stop after the host key and never authenticate. */
export type OpenSftp = (options: { address: string; port: number; username: string; password: string | null; hostKey: string | null }) => Promise<{ fingerprint: string; session: SftpSession | null }>;

const publicV4 = (value: string) => ipaddr.IPv4.isValidFourPartDecimal(value) && ipaddr.IPv4.parse(value).range() === "unicast";

/** A records for a host name: the runtime's resolver first, DNS-over-HTTPS as the fallback. */
async function lookupV4(host: string): Promise<string[]> {
  try {
    const dns = await import("node:dns/promises");
    const found = await dns.resolve4(host);
    if (found.length) return found;
  } catch { /* fall through to DNS-over-HTTPS */ }
  const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("lookup failed");
  const body = await response.json() as { Answer?: { type?: number; data?: string }[] };
  return (body.Answer ?? []).filter(a => a.type === 1).map(a => String(a.data ?? ""));
}

/** One public IPv4 address for the saved host; every answer must be public so a name cannot point inward. */
export async function publicAddress(host: string, lookup: (host: string) => Promise<string[]> = lookupV4): Promise<string> {
  if (/^[0-9.]+$/.test(host)) {
    if (!publicV4(host)) throw new SftpPreviewError(DIRECT_MESSAGES.address);
    return host;
  }
  let answers: string[];
  try { answers = await lookup(host); } catch { throw new SftpPreviewError(DIRECT_MESSAGES.lookup); }
  if (!answers.length) throw new SftpPreviewError(DIRECT_MESSAGES.lookup);
  if (!answers.every(answer => publicV4(answer))) throw new SftpPreviewError(DIRECT_MESSAGES.address);
  return answers[0] as string;
}

/** `SHA256:…` as OpenSSH prints it, so the fingerprint can be compared with the server's own. */
export function fingerprintLabel(hex: string): string {
  const bytes = hex.match(/../g)?.map(pair => parseInt(pair, 16)) ?? [];
  return `SHA256:${btoa(String.fromCharCode(...bytes)).replace(/=+$/, "")}`;
}

export async function fetchSftpDirect(
  source: { id: string; dealership_id: string; sftp_config: unknown },
  password: string,
  deps: { open: OpenSftp; resolve?: (host: string) => Promise<string>; pause?: (ms: number) => Promise<void>; timeoutMs?: number },
) {
  const cfg = sftpConfigSchema.parse(source.sftp_config);
  const address = await (deps.resolve ?? publicAddress)(cfg.host);
  const target = { address, port: cfg.port, username: cfg.username };
  if (!cfg.host_key_sha256) {
    const { fingerprint } = await deps.open({ ...target, password: null, hostKey: null });
    if (!/^[a-f0-9]{64}$/.test(fingerprint)) throw new SftpPreviewError(DIRECT_MESSAGES.noAnswer);
    throw new SftpHostKeyNeeded(fingerprint);
  }
  if (!password) throw new SftpPreviewError("Save this dealership's SFTP password before testing.");
  const { session } = await deps.open({ ...target, password, hostKey: cfg.host_key_sha256 });
  if (!session) throw new SftpPreviewError(DIRECT_MESSAGES.noAnswer);
  const pause = deps.pause ?? ((ms: number) => new Promise<void>(done => setTimeout(done, ms)));
  try {
    return await withDeadline(deps.timeoutMs ?? FETCH_TIMEOUT_MS, async () => {
      const root = await session.realPath(cfg.remote_dir);
      const entries = await session.list(root);
      if (entries.length > MAX_ENTRIES) throw new SftpPreviewError(DIRECT_MESSAGES.folder);
      const file = pickFile(entries.filter(e => e.file && e.name !== "." && e.name !== ".." && !/[\\/\u0000-\u001f]/.test(e.name)), cfg);
      if (!file) throw new SftpPreviewError(DIRECT_MESSAGES.none);
      if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_BYTES) throw new SftpPreviewError(DIRECT_MESSAGES.size);
      const remote = `${root.replace(/\/+$/, "")}/${file.name}`;
      // A link that leads out of the saved folder is refused.
      if (await session.realPath(remote) !== remote) throw new SftpPreviewError(DIRECT_MESSAGES.read);
      const before = await session.stat(remote);
      await pause(2000);
      const stable = await session.stat(remote);
      if (before.size !== file.size || before.modifiedAt !== file.modifiedAt || stable.size !== before.size || stable.modifiedAt !== before.modifiedAt) throw new SftpPreviewError(DIRECT_MESSAGES.moving);
      const bytes = await session.read(remote, file.size);
      const after = await session.stat(remote);
      if (bytes.byteLength !== file.size || after.size !== stable.size || after.modifiedAt !== stable.modifiedAt) throw new SftpPreviewError(DIRECT_MESSAGES.changed);
      let text: string;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { throw new SftpPreviewError(DIRECT_MESSAGES.text); }
      return { sourceId: source.id, dealershipId: source.dealership_id, fileName: file.name, bytes: bytes.byteLength, modifiedAt: file.modifiedAt, text };
    }, () => new SftpPreviewError(DIRECT_MESSAGES.stalled));
  } finally { session.end(); }
}

/** ssh2 adapter. Loaded on demand so no SSH code runs unless a manager starts a test. */
export const openSsh2: OpenSftp = async options => {
  // ssh2 is CommonJS and reads __dirname while loading (for a Windows-only helper it never uses here).
  const scope = globalThis as { __dirname?: string };
  scope.__dirname ??= "/";
  const loaded: typeof import("ssh2") & { default?: typeof import("ssh2") } = await import("ssh2");
  const { Client } = loaded.default ?? loaded;
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let fingerprint = ""; let mismatch = false; let settled = false;
    const close = () => { try { conn.end(); } catch { /* already closed */ } };
    const fail = (message: string) => { if (settled) return; settled = true; clearTimeout(timer); close(); reject(new SftpPreviewError(message)); };
    const finish = (value: Awaited<ReturnType<OpenSftp>>) => { if (settled) return; settled = true; clearTimeout(timer); resolve(value); };
    const timer = setTimeout(() => fail(DIRECT_MESSAGES.noAnswer), 25000);
    const ended = (error?: { level?: string }) => {
      if (fingerprint && !options.hostKey) { close(); return finish({ fingerprint, session: null }); }
      if (mismatch) return fail(DIRECT_MESSAGES.changedKey);
      fail(error?.level === "client-authentication" ? DIRECT_MESSAGES.login : DIRECT_MESSAGES.noAnswer);
    };
    conn.on("error", error => ended(error));
    conn.on("close", () => ended());
    conn.on("ready", () => {
      conn.sftp((error, sftp) => {
        if (error) return fail(DIRECT_MESSAGES.subsystem);
        const wrap = <T>(message: string, run: (done: (error: unknown, value?: T) => void) => void) => new Promise<T>((ok, no) => run((e, value) => e ? no(new SftpPreviewError(message)) : ok(value as T)));
        finish({ fingerprint, session: {
          realPath: path => wrap<string>(DIRECT_MESSAGES.folder, done => sftp.realpath(path, done)),
          list: dir => wrap<RemoteEntry[]>(DIRECT_MESSAGES.folder, done => sftp.readdir(dir, (e, list) => done(e, list?.map(item => ({ name: item.filename, size: item.attrs.size, modifiedAt: item.attrs.mtime * 1000, file: item.attrs.isFile() }))))),
          stat: path => wrap<{ size: number; modifiedAt: number }>(DIRECT_MESSAGES.read, done => sftp.stat(path, (e, stats) => done(e, stats && { size: stats.size, modifiedAt: stats.mtime * 1000 }))),
          read: (path, max) => new Promise<Uint8Array>((ok, no) => {
            const chunks: Uint8Array[] = []; let total = 0;
            const stream = sftp.createReadStream(path);
            stream.on("data", (chunk: Uint8Array) => {
              total += chunk.byteLength;
              if (total > max) { stream.destroy(); no(new SftpPreviewError(DIRECT_MESSAGES.changed)); } else chunks.push(chunk);
            });
            stream.on("error", () => no(new SftpPreviewError(DIRECT_MESSAGES.read)));
            stream.on("end", () => { const all = new Uint8Array(total); let at = 0; for (const chunk of chunks) { all.set(chunk, at); at += chunk.byteLength; } ok(all); });
          }),
          end: close,
        } });
      });
    });
    try {
      conn.connect({
        host: options.address, port: options.port, username: options.username, readyTimeout: 20000,
        ...(options.password === null ? {} : { password: options.password }),
        hostHash: "sha256",
        // The password is only offered after this returns true, so an untrusted or changed server never receives it.
        hostVerifier: (hash: string) => {
          fingerprint = hash;
          if (!options.hostKey) return false;
          mismatch = !constantTimeEqual(hash, options.hostKey);
          return !mismatch;
        },
        algorithms: {
          // Fixed lists so the preview and the published server negotiate the same host key type (and so the same
          // fingerprint), and never the ChaCha20-Poly1305 cipher, whose helper the published build leaves out.
          serverHostKey: ["ssh-ed25519", "ecdsa-sha2-nistp256", "ecdsa-sha2-nistp384", "ecdsa-sha2-nistp521", "rsa-sha2-512", "rsa-sha2-256"],
          cipher: ["aes128-gcm@openssh.com", "aes256-gcm@openssh.com", "aes128-ctr", "aes192-ctr", "aes256-ctr"],
          compress: ["none"],
        },
      });
    } catch { fail(DIRECT_MESSAGES.noAnswer); }
  });
};

/** Fetch the same verified file for the existing release-gated scheduled importer. */
export async function fetchSftpFeed(
  source: { id: string; dealership_id: string; sftp_config: unknown },
  password: string,
) {
  const file = await fetchSftpDirect(source, password, { open: openSsh2 });
  return { text: file.text, contentType: "text/csv", fileName: file.fileName, modifiedAt: file.modifiedAt };
}
