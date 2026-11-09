import { it, expect } from "vitest";
import QRCode from "qrcode";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import { demoQrUrl } from "./inventory";
it("printed test QR decodes to reserved non-production destination", async()=>{
  const target=demoQrUrl("demo-1");
  const png=PNG.sync.read(await QRCode.toBuffer(target,{width:320,margin:4,errorCorrectionLevel:"M"}));
  const decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
  expect(decoded?.data).toBe("https://demo.invalid/dealeriq/vehicle/demo-1?mode=DEMO");
});