import { z } from "zod";
import { NON_OWNER_LEVEL_ROLES } from "./roles";

export const ROSTER_ROLES = NON_OWNER_LEVEL_ROLES;
export const rosterRowSchema = z.object({
  full_name: z.string().trim().min(1, "Full name is required").max(120),
  job_title: z.string().trim().max(160),
  email: z.string().trim().toLowerCase().email("Valid work email is required").max(254),
  phone: z.string().trim().max(30).refine(v => !v || /^\+?[\d\s().-]+$/.test(v) && v.replace(/\D/g, "").length >= 10, "Check phone number"),
  role: z.enum(ROSTER_ROLES).default("consultant"),
});
export type RosterRow = z.infer<typeof rosterRowSchema>;
export type PdfWord = { str: string; x: number; y: number };

/** PDF coordinates preserve table columns without guessing where a multiword name ends. */
export function pdfLines(words: PdfWord[]): string[] {
  const groups: { y: number; words: PdfWord[] }[] = [];
  for (const word of [...words].sort((a, b) => b.y - a.y || a.x - b.x)) {
    if (!word.str.trim()) continue;
    const line = groups.find(g => Math.abs(g.y - word.y) < 3);
    if (line) line.words.push(word); else groups.push({ y: word.y, words: [word] });
  }
  const header = groups.find(g => g.words.some(w => /^name$/i.test(w.str.trim())) && g.words.some(w => /^email$/i.test(w.str.trim())));
  const columns = header?.words.filter(w => /^(name|role|title|job title|email|phone)$/i.test(w.str.trim())).sort((a, b) => a.x - b.x);
  if (!columns || columns.length !== 4) return groups.map(g => g.words.sort((a, b) => a.x - b.x).map(w => w.str).join(" "));
  return groups.map(g => {
    if (g.y >= (header?.y ?? Infinity)) return g.words.map(w => w.str).join(" ");
    const cells = ["", "", "", ""];
    for (const w of g.words.sort((a, b) => a.x - b.x)) {
      if (w.str.trim() === "|") continue;
      let col = 0;
      for (let i = 1; i < columns.length; i++) if (w.x >= (columns[i]?.x ?? Infinity) - 5) col = i;
      cells[col] = `${cells[col]} ${w.str}`.trim();
    }
    return cells.join(" | ");
  });
}

export function parseRosterLines(lines: string[]): RosterRow[] {
  const rows: RosterRow[] = [];
  const titles = /\s+(General Sales Manager|General Manager|Sales Manager|F&I Director|F&I Manager|Finance Manager|Sales Consultant|Inventory Manager|Sales|F&I|Porter)\s*$/i;
  for (const line of lines) {
    if (/^\s*name\s*\|/i.test(line) || /\bname\s+role\s+email\s+phone\b/i.test(line)) continue;
    const cells = line.split("|").map(s => s.trim());
    if (cells.length === 4 && (cells[2] || /\d{3}[-(). ]*\d{3}/.test(cells[3] ?? ""))) {
      rows.push({ full_name: cells[0] ?? "", job_title: cells[1] ?? "", email: (cells[2] ?? "").toLowerCase(), phone: cells[3] ?? "", role: "consultant" });
      continue;
    }
    const email = line.match(/\S+@\S+/)?.[0];
    if (!email) continue;
    const before = line.slice(0, line.indexOf(email)).trim();
    const title = before.match(titles);
    rows.push({ full_name: title ? before.slice(0, title.index).trim() : before, job_title: title?.[1] ?? "", email: email.toLowerCase(), phone: line.slice(line.indexOf(email) + email.length).trim(), role: "consultant" });
  }
  return rows;
}

export function rosterIssues(rows: RosterRow[]): string[][] {
  const seen = new Set<string>();
  return rows.map(row => {
    const result = rosterRowSchema.safeParse(row);
    const issues = result.success ? [] : result.error.issues.map(i => i.message);
    const email = row.email.trim().toLowerCase();
    if (email && seen.has(email)) issues.push("Duplicate email in this file");
    seen.add(email);
    return issues;
  });
}

export type RosterOutcome = { email: string; status: string; issue?: string | undefined };
export type RosterAdapter = {
  save: (row: RosterRow) => Promise<{ id: string; status: string; role: string; invitation_id: string | null; imported: boolean } | null>;
  details: (id: string, row: RosterRow) => Promise<void>;
  invite: (id: string) => Promise<string | null>;
  email: (id: string) => Promise<{ ok: boolean; message?: string }>;
};
/** Retrying uses the unique roster entry and original permission; never resends an existing invite. */
export async function commitRoster(rows: RosterRow[], createInvites: boolean, sendEmails: boolean, adapter: RosterAdapter): Promise<RosterOutcome[]> {
  const issues = rosterIssues(rows);
  const results: RosterOutcome[] = [];
  for (const [i, raw] of rows.entries()) {
    if (issues[i]?.length) { results.push({ email: raw.email, status: "Not imported", issue: issues[i]?.join("; ") }); continue; }
    const row = rosterRowSchema.parse(raw);
    try {
      const entry = await adapter.save(row);
      if (!entry) { results.push({ email: row.email, status: "Already a member or pending invitation" }); continue; }
      if (entry.role !== row.role) { results.push({ email: row.email, status: "Existing roster entry", issue: "Saved permission differs; existing access was not changed." }); continue; }
      await adapter.details(entry.id, row);
      if (!createInvites) { results.push({ email: row.email, status: entry.imported ? "Roster saved · no access granted" : "Already on roster · no access changed" }); continue; }
      if (entry.invitation_id || entry.status !== "draft") { results.push({ email: row.email, status: "Already invited · not resent" }); continue; }
      const invitationId = await adapter.invite(entry.id);
      if (!invitationId) { results.push({ email: row.email, status: "Already a member or pending invitation" }); continue; }
      if (sendEmails) {
        const sent = await adapter.email(invitationId);
        results.push({ email: row.email, status: sent.ok ? "Invitation emailed" : "Invitation created · email not sent", issue: sent.message });
      } else results.push({ email: row.email, status: "Invitation link created · no email sent" });
    } catch { results.push({ email: row.email, status: "Needs retry", issue: "Could not finish this row. Retry safely; saved employees and invitations are not duplicated." }); }
  }
  return results;
}