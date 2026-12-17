import { describe, expect, it } from "vitest";
import { SFTP_FILE_MAX_AGE_MS, SFTP_SKIP_REASONS, scheduledSftpDecision } from "./sftp-sync";

const now = Date.parse("2026-12-17T12:30:00Z");
const input = (over: Partial<Parameters<typeof scheduledSftpDecision>[0]> = {}) => ({
  modifiedAt: now - 60 * 60 * 1000,
  previousContentHash: null,
  contentHash: "new-file",
  now,
  ...over,
});

describe("scheduled SFTP delivery safeguards", () => {
  it("imports a fresh file with new content", () => {
    expect(scheduledSftpDecision(input())).toEqual({ kind: "import" });
  });

  it("skips content already imported without treating it as a failure", () => {
    expect(scheduledSftpDecision(input({ previousContentHash: "same", contentHash: "same" }))).toEqual({
      kind: "skip", reason: SFTP_SKIP_REASONS.unchanged, warning: false,
    });
  });

  it("skips a new file that is more than 36 hours old", () => {
    expect(scheduledSftpDecision(input({ modifiedAt: now - SFTP_FILE_MAX_AGE_MS - 1 }))).toEqual({
      kind: "skip", reason: SFTP_SKIP_REASONS.stale, warning: true,
    });
  });

  it("skips invalid and future modification times", () => {
    expect(scheduledSftpDecision(input({ modifiedAt: undefined }))).toEqual({
      kind: "skip", reason: SFTP_SKIP_REASONS.invalidTime, warning: true,
    });
    expect(scheduledSftpDecision(input({ modifiedAt: now + 6 * 60 * 1000 }))).toEqual({
      kind: "skip", reason: SFTP_SKIP_REASONS.future, warning: true,
    });
  });

  it("skips even slightly future-dated files but accepts the current timestamp", () => {
    for (const offset of [1, 60 * 1000]) {
      expect(scheduledSftpDecision(input({ modifiedAt: now + offset }))).toEqual({
        kind: "skip", reason: SFTP_SKIP_REASONS.future, warning: true,
      });
    }
    expect(scheduledSftpDecision(input({ modifiedAt: now }))).toEqual({ kind: "import" });
  });
});
