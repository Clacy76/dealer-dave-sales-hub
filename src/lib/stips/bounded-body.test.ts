import { describe, expect, it } from "vitest";
import { readBoundedBody } from "./bounded-body";
import { MAX_BYTES } from "./states";

describe("stip upload request limit", () => {
  it("rejects a headerless body larger than the 10 MB file plus multipart allowance", async () => {
    const limit = MAX_BYTES + 64 * 1024;
    const request = new Request("https://example.test", { method: "POST", body: new Uint8Array(limit + 1) });
    expect(request.headers.has("content-length")).toBe(false);
    expect(await readBoundedBody(request, limit)).toBeNull();
  });
  it("preserves an accepted request's bytes", async () => {
    const request = new Request("https://example.test", { method: "POST", body: new Uint8Array([1, 2, 3]) });
    expect(await readBoundedBody(request, MAX_BYTES + 64 * 1024)).toEqual(new Uint8Array([1, 2, 3]));
  });
});