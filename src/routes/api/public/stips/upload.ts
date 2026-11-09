import { createFileRoute } from "@tanstack/react-router";
import { MAX_BYTES, sniffMime } from "@/lib/stips/states";
import { readBoundedBody } from "@/lib/stips/bounded-body";

/** Customer stip upload. The token (not a session) authorizes; the DB re-checks link state, item and limits. Files are encrypted before storage. */
export const Route = createFileRoute("/api/public/stips/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const bad = (m: string, s = 400) => Response.json({ error: m }, { status: s });
        const body = await readBoundedBody(request, MAX_BYTES + 64 * 1024);
        if (!body) return bad("File is larger than 10 MB.", 413);
        const form = await new Response(new Blob([body as BlobPart]), { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData().catch(() => null);
        const token = String(form?.get("token") ?? ""); const stip = String(form?.get("stip") ?? ""); const file = form?.get("file");
        if (!/^[a-f0-9]{64}$/.test(token) || !/^[0-9a-f-]{36}$/.test(stip) || !(file instanceof File)) return bad("Missing file or link.");
        if (file.size === 0 || file.size > MAX_BYTES) return bad("File must be between 1 byte and 10 MB.", 413);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const mime = sniffMime(bytes);
        if (!mime) return bad("Only PDF, JPG or PNG files are accepted.", 415);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { encryptBytes } = await import("@/lib/stips/crypto.server");
        const check = await supabaseAdmin.rpc("stip_portal_check", { _token: token, _stip: stip });
        const row = check.data?.[0];
        if (check.error || !row) return bad(check.error?.message ?? "This link is no longer active.", 403);
        const path = `${row.dealership_id}/${row.deal_id}/${stip}/${crypto.randomUUID()}.enc`;
        const up = await supabaseAdmin.storage.from("deal-stips").upload(path, await encryptBytes(bytes), { contentType: "application/octet-stream", upsert: false });
        if (up.error) return bad("Upload failed. Please try again.", 500);
        const rec = await supabaseAdmin.rpc("stip_portal_record", { _token: token, _stip: stip, _path: path, _mime: mime, _size: file.size });
        if (rec.error) { await supabaseAdmin.storage.from("deal-stips").remove([path]); return bad(rec.error.message, 403); }
        return Response.json({ status: rec.data });
      },
    },
  },
});
