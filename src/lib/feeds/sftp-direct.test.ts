import { describe, expect, it, vi } from "vitest";
import { DIRECT_MESSAGES, SftpHostKeyNeeded, fetchSftpDirect, fingerprintLabel, publicAddress, type OpenSftp, type RemoteEntry, type SftpSession } from "./sftp-direct.server";

const KEY = "ab".repeat(32);
const source = (extra: Record<string, unknown> = {}) => ({ id: "s1", dealership_id: "d1", sftp_config: { host: "203.0.113.10", port: 22, username: "dealer", remote_dir: "/data", file_pattern: "*.csv", match_keyword: "", host_key_sha256: KEY, ...extra } });
const text = "VIN,Stock\n1HGCM82633A004352,A1";
function session(files: RemoteEntry[], over: Partial<SftpSession> = {}): SftpSession & { end: ReturnType<typeof vi.fn> } {
  return { realPath: async p => p, list: async () => files, stat: async p => { const f = files.find(x => p.endsWith(`/${x.name}`)); return { size: f?.size ?? 0, modifiedAt: f?.modifiedAt ?? 0 }; }, read: async () => new TextEncoder().encode(text), end: vi.fn(), ...over } as SftpSession & { end: ReturnType<typeof vi.fn> };
}
const pause = async () => {};
const resolve = async (h: string) => h;

describe("direct SFTP preview", () => {
  it("identifies an untrusted server without ever offering the password", async () => {
    const open = vi.fn<OpenSftp>(async () => ({ fingerprint: KEY, session: null }));
    await expect(fetchSftpDirect(source({ host_key_sha256: undefined }), "pw", { open, resolve, pause })).rejects.toBeInstanceOf(SftpHostKeyNeeded);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]?.[0]).toMatchObject({ password: null, hostKey: null });
  });
  it("pins the trusted fingerprint and returns the newest matching file", async () => {
    const s = session([{ name: "old.csv", size: text.length, modifiedAt: 1000, file: true }, { name: "new.csv", size: text.length, modifiedAt: 5000, file: true }, { name: "newer.txt", size: 9, modifiedAt: 9000, file: true }, { name: "dir.csv", size: 9, modifiedAt: 9999, file: false }]);
    const open = vi.fn<OpenSftp>(async () => ({ fingerprint: KEY, session: s }));
    const file = await fetchSftpDirect(source(), "pw", { open, resolve, pause });
    expect(open.mock.calls[0]?.[0]).toMatchObject({ address: "203.0.113.10", port: 22, username: "dealer", password: "pw", hostKey: KEY });
    expect(file).toMatchObject({ fileName: "new.csv", bytes: text.length, modifiedAt: 5000, text });
    expect(s.end).toHaveBeenCalled();
  });
  it("refuses a file that is still changing, a link out of the folder, and an empty match", async () => {
    let n = 0;
    const moving = session([{ name: "a.csv", size: text.length, modifiedAt: 1, file: true }], { stat: async () => ({ size: text.length, modifiedAt: ++n > 1 ? 2 : 1 }) });
    await expect(fetchSftpDirect(source(), "pw", { open: async () => ({ fingerprint: KEY, session: moving }), resolve, pause })).rejects.toThrow(DIRECT_MESSAGES.moving);
    expect(moving.end).toHaveBeenCalled();
    const linked = session([{ name: "a.csv", size: text.length, modifiedAt: 1, file: true }], { realPath: async p => p.endsWith("a.csv") ? "/etc/passwd" : p });
    await expect(fetchSftpDirect(source(), "pw", { open: async () => ({ fingerprint: KEY, session: linked }), resolve, pause })).rejects.toThrow(DIRECT_MESSAGES.read);
    await expect(fetchSftpDirect(source(), "pw", { open: async () => ({ fingerprint: KEY, session: session([]) }), resolve, pause })).rejects.toThrow(DIRECT_MESSAGES.none);
  });
  it("gives up on a server that stops answering mid-read and closes the session", async () => {
    const stalled = session([{ name: "a.csv", size: text.length, modifiedAt: 1, file: true }], { list: () => new Promise<RemoteEntry[]>(() => {}) });
    await expect(fetchSftpDirect(source(), "pw", { open: async () => ({ fingerprint: KEY, session: stalled }), resolve, pause, timeoutMs: 50 })).rejects.toThrow(DIRECT_MESSAGES.stalled);
    expect(stalled.end).toHaveBeenCalled();
  });
  it("opens no connection to private or unresolvable hosts", async () => {
    for (const host of ["10.0.0.5", "127.0.0.1", "192.168.1.9", "169.254.169.254", "0.0.0.0"]) await expect(publicAddress(host)).rejects.toThrow(DIRECT_MESSAGES.address);
    expect(await publicAddress("159.65.248.5")).toBe("159.65.248.5");
    const dns = (answers: string[]) => async () => answers;
    expect(await publicAddress("files.example.com", dns(["8.8.8.8"]))).toBe("8.8.8.8");
    await expect(publicAddress("files.example.com", dns(["8.8.8.8", "10.0.0.1"]))).rejects.toThrow(DIRECT_MESSAGES.address);
    await expect(publicAddress("files.example.com", dns([]))).rejects.toThrow(DIRECT_MESSAGES.lookup);
  });
  it("prints the fingerprint the way OpenSSH does", () => {
    expect(fingerprintLabel("00".repeat(32))).toBe(`SHA256:${"A".repeat(43)}`);
  });
});
