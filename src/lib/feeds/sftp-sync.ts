export const SFTP_FILE_MAX_AGE_MS = 36 * 60 * 60 * 1000;
export const SFTP_FILE_FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

export const SFTP_SKIP_REASONS = {
  unchanged: "The newest SFTP file has the same content as the last successful import. No inventory was changed.",
  invalidTime: "The SFTP file has an invalid modification time. No inventory was changed.",
  future: "The SFTP file's modification time is in the future. No inventory was changed.",
  stale: "The newest SFTP file is more than 36 hours old. No inventory was changed.",
} as const;

export type SftpScheduleDecision =
  | { kind: "import" }
  | { kind: "skip"; reason: string; warning: boolean };

/** Scheduled SFTP imports require a fresh file and never reimport unchanged content. */
export function scheduledSftpDecision(input: {
  modifiedAt: number | undefined;
  previousContentHash: string | null;
  contentHash: string;
  now: number;
}): SftpScheduleDecision {
  if (input.previousContentHash && input.previousContentHash === input.contentHash) {
    return { kind: "skip", reason: SFTP_SKIP_REASONS.unchanged, warning: false };
  }
  if (input.modifiedAt === undefined || !Number.isFinite(input.modifiedAt) || input.modifiedAt <= 0) {
    return { kind: "skip", reason: SFTP_SKIP_REASONS.invalidTime, warning: true };
  }
  if (input.modifiedAt > input.now + SFTP_FILE_FUTURE_TOLERANCE_MS) {
    return { kind: "skip", reason: SFTP_SKIP_REASONS.future, warning: true };
  }
  if (input.now - input.modifiedAt > SFTP_FILE_MAX_AGE_MS) {
    return { kind: "skip", reason: SFTP_SKIP_REASONS.stale, warning: true };
  }
  return { kind: "import" };
}
