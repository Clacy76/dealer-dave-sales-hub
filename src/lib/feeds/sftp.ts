import { z } from "zod";

/** Non-secret SFTP connection metadata. Passwords never live here. */
export const sftpConfigSchema = z.object({
  host: z.string().trim().min(1, "Host is required").max(253).regex(/^[A-Za-z0-9.-]+$/, "Host must be a hostname or IP address"),
  port: z.coerce.number().int().min(1).max(65535).default(22),
  username: z.string().trim().min(1, "Username is required").max(128),
  remote_dir: z.string().trim().max(512).default("/").transform(d => (d.startsWith("/") ? d : `/${d}`)),
  file_pattern: z.string().trim().max(128).default("*.csv"),
  match_keyword: z.string().trim().max(128).default(""),
  /** SHA-256 of the server's SSH host key (hex), saved once a manager confirms the server. Not a secret. */
  host_key_sha256: z.string().trim().toLowerCase().regex(/^[a-f0-9]{64}$/, "Server fingerprint must be 64 hex characters").optional(),
});
export type SftpConfig = z.infer<typeof sftpConfigSchema>;

/** Bounded dynamic programming: wildcard segments never cause regex backtracking. */
function globMatches(name: string, glob: string): boolean {
  const text = name.toLowerCase();
  const pattern = glob.toLowerCase();
  let previous = new Uint8Array(text.length + 1);
  previous[0] = 1;
  for (const token of pattern) {
    const current = new Uint8Array(text.length + 1);
    if (token === "*") current[0] = previous[0] ?? 0;
    for (let i = 1; i <= text.length; i++) {
      current[i] = token === "*" ? ((previous[i] || current[i - 1]) ? 1 : 0)
        : ((token === "?" || token === text[i - 1]) && previous[i - 1] ? 1 : 0);
    }
    previous = current;
  }
  return previous[text.length] === 1;
}

/** Does a remote file name match the pattern and (optional) keyword? */
export function fileMatches(name: string, cfg: Pick<SftpConfig, "file_pattern" | "match_keyword">): boolean {
  if (name.length > 255 || cfg.file_pattern.length > 128 || cfg.match_keyword.length > 128) return false;
  if (!globMatches(name, cfg.file_pattern || "*")) return false;
  const kw = cfg.match_keyword.trim().toLowerCase();
  return !kw || name.toLowerCase().includes(kw);
}

/** Pick the newest matching file, as an ETL run would. */
export function pickFile<T extends { name: string; modifiedAt: number }>(files: T[], cfg: Pick<SftpConfig, "file_pattern" | "match_keyword">): T | null {
  return files.filter(f => fileMatches(f.name, cfg)).sort((a, b) => b.modifiedAt - a.modifiedAt)[0] ?? null;
}
