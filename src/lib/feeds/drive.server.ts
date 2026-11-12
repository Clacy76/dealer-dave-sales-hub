import { DRIVE_MAX_BYTES, selectDriveFile, type DriveSetup } from "./drive";
import { readPushBody } from "./push-body";

const BASE = "https://connector-gateway.lovable.dev/google_drive/drive/v3";
export function driveConnectionReady() {
  return Boolean(process.env["GOOGLE_DRIVE_API_KEY"] && process.env["LOVABLE_API_KEY"]);
}
/** Exact Drive endpoints only; never accept provider URLs or OAuth tokens from the client. */
export async function readDriveCsv(setup: DriveSetup, fetcher: typeof fetch = fetch) {
  const connection = process.env["GOOGLE_DRIVE_API_KEY"];
  const gateway = process.env["LOVABLE_API_KEY"];
  if (!connection || !gateway) throw new Error("Google Drive is not connected to this app. Link an authorized read-only account first.");
  const headers = { Authorization: `Bearer ${gateway}`, "X-Connection-Api-Key": connection };
  async function request(path: string) {
    const response = await fetcher(`${BASE}${path}`, { headers, redirect: "error", signal: AbortSignal.timeout(20_000) });
    if (!response.ok) {
      const body = await readPushBody(new Request("https://bounded.invalid", { method: "POST", body: response.body, duplex: "half" } as RequestInit), 16_384);
      console.error(`Drive request failed [${response.status}]: ${body}`);
      throw new Error(`Google Drive request failed [${response.status}]: ${body}`);
    }
    return response;
  }
  const q = `'${setup.folderId}' in parents and name = '${setup.fileName}' and trashed = false`;
  const params = new URLSearchParams({ q, fields: "nextPageToken,files(id,name,mimeType,parents,modifiedTime,size,version,md5Checksum)", pageSize: "100", supportsAllDrives: "true", includeItemsFromAllDrives: "true" });
  const listing = await request(`/files?${params}`);
  const listText = await readPushBody(new Request("https://bounded.invalid", { method: "POST", body: listing.body, duplex: "half" } as RequestInit), 200_000);
  const payload = JSON.parse(listText) as { files?: Parameters<typeof selectDriveFile>[0]; nextPageToken?: string };
  if (payload.nextPageToken) throw new Error("Too many matching files; use a dedicated feed folder.");
  const file = selectDriveFile(payload.files ?? [], setup);
  const fields = "id,name,mimeType,parents,modifiedTime,size,version,md5Checksum";
  const media = await request(`/files/${file.id}?alt=media&supportsAllDrives=true`);
  const text = await readPushBody(new Request("https://bounded.invalid", { method: "POST", body: media.body, duplex: "half" } as RequestInit), DRIVE_MAX_BYTES, 20_000);
  const after = await request(`/files/${file.id}?fields=${fields}&supportsAllDrives=true`);
  const latest = JSON.parse(await readPushBody(new Request("https://bounded.invalid", { method: "POST", body: after.body, duplex: "half" } as RequestInit), 16_384));
  selectDriveFile([latest], setup);
  const before = file as typeof file & { version?: string; md5Checksum?: string };
  if (!before.version || before.version !== latest.version || before.modifiedTime !== latest.modifiedTime || before.size !== latest.size || before.md5Checksum !== latest.md5Checksum || Number(before.size) !== new TextEncoder().encode(text).byteLength) throw new Error("Drive file changed while downloading; nothing was imported. Retry after delivery finishes.");
  return { text, fileId: file.id, modifiedTime: file.modifiedTime, version: before.version };
}