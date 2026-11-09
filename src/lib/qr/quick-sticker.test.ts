import { expect, it } from "vitest";
import { quickStickerHtml } from "./quick-sticker";
const input = { image: "data:image/png;base64,AAAA", title: "2021 BMW X5", stock: "E36545", price: 34998, width: 63.5, height: 82.55, showPrice: false };
it("uses explicitly selected label dimensions instead of a printer assumption", () => {
  expect(quickStickerHtml({ ...input, width: 50, height: 80 })).toContain("size:50mm 80mm");
  expect(() => quickStickerHtml({ ...input, width: 20 })).toThrow();
});
it("prints the actual supplied price only when selected", () => {
  expect(quickStickerHtml(input)).not.toContain("$34,998");
  expect(quickStickerHtml({ ...input, showPrice: true })).toContain("$34,998");
});
it("escapes all dealer and vehicle text and refuses an untrusted image", () => {
  expect(quickStickerHtml({ ...input, stock: '<script>alert("x")</script>' })).not.toContain("<script>");
  expect(() => quickStickerHtml({ ...input, image: '" onerror="alert(1)' })).toThrow();
});