import { z } from "zod";

/** Non-secret SFTP connection metadata. Passwords never live here. */
export const sftpConfigSchema = z.object({
  host: z.string().trim().min(1, "Host is required").max(253).regex(/^[A-Za-z0-9.-]+$/, "Host must be a hostname or IP address"),
  port: z.coerce.number().int().min(1).max(65535).default(22),
  username: z.string().trim().min(1, "Username is required").max(128),
  remote_dir: z.string().trim().max(512).default("/").transform(d => (d.startsWith("/") ? d : `/${d}`)),
  file_pattern: z.string().trim().max(128).default("*.csv"),
  match_keyword: z.string().trim().max(128).default(""),
});
export type SftpConfig = z.infer<typeof sftpConfigSchema>;

function globToRegex(glob: string): RegExp {
  const esc = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${esc}$`, "i");
}

/** Does a remote file name match the pattern and (optional) keyword? */
export function fileMatches(name: string, cfg: Pick<SftpConfig, "file_pattern" | "match_keyword">): boolean {
  if (!globToRegex(cfg.file_pattern || "*").test(name)) return false;
  const kw = cfg.match_keyword.trim().toLowerCase();
  return !kw || name.toLowerCase().includes(kw);
}

/** Pick the newest matching file, as an ETL run would. */
export function pickFile<T extends { name: string; modifiedAt: number }>(files: T[], cfg: Pick<SftpConfig, "file_pattern" | "match_keyword">): T | null {
  return files.filter(f => fileMatches(f.name, cfg)).sort((a, b) => b.modifiedAt - a.modifiedAt)[0] ?? null;
}
