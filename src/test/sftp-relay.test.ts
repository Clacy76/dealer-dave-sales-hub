import { describe, it, expect } from "vitest";
// @ts-expect-error plain JS relay module
import { sign, pickFile, deliveryId } from "../../scripts/sftp-relay/lib.mjs";
import { webhookSignature, verifyWebhook } from "@/lib/feeds/security";

describe("sftp relay", () => {
  it("signs exactly like the server verifies", async () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = sign("secret", ts, "vin\n1HG");
    expect(sig).toBe(await webhookSignature("secret", ts, "vin\n1HG"));
    expect(await verifyWebhook("secret", { timestamp: ts, signature: `sha256=${sig}`, delivery: deliveryId("a", "x") }, "vin\n1HG")).toBeNull();
  });
  it("delivery id is per source and content", () => {
    expect(deliveryId("a", "x")).toBe(deliveryId("a", "x"));
    expect(deliveryId("a", "x")).not.toBe(deliveryId("b", "x"));
  });
  it("picks newest matching file, ignoring folders", () => {
    const files = [{ name: "d.csv", type: "d", modifyTime: 9 }, { name: "hi-1.csv", type: "-", modifyTime: 1 }, { name: "hi-2.csv", type: "-", modifyTime: 2 }];
    expect(pickFile(files, { filePattern: "*.csv", matchKeyword: "hi" }).name).toBe("hi-2.csv");
  });
});
