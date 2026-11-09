import { describe, it, expect } from "vitest";
import { detectLanguage, chooseLanguage, safeTranslate, speechAvailable, langOf } from "./languages";
const all = ["en", "es", "zh-CN", "yue", "vi", "hi", "ur", "pa", "ar", "ko", "fr"] as const;
describe("language detection", () => {
  it.each([
    ["Is this truck still available?", "en"], ["Hola, me interesa esta camioneta", "es"], ["这辆车还有吗？多少钱", "zh-CN"],
    ["呢架車幾錢呀？我想睇吓", "yue"], ["Xe này còn không? Giá bao nhiêu?", "vi"], ["क्या यह गाड़ी उपलब्ध है?", "hi"],
    ["کیا یہ گاڑی دستیاب ہے؟", "ur"], ["ਕੀ ਇਹ ਗੱਡੀ ਉਪਲਬਧ ਹੈ?", "pa"], ["هل هذه السيارة متوفرة؟", "ar"], ["이 차 아직 있나요?", "ko"],
    ["Bonjour, la voiture est disponible ?", "fr"],
  ])("%s → %s", (msg, code) => expect(detectLanguage(msg).code).toBe(code));
  it("short Latin text is low confidence", () => expect(detectLanguage("ok").confidence).toBeLessThan(0.7));
});
describe("switching", () => {
  it("switches mid-chat when confident", () => expect(chooseLanguage("en", "auto", "이 차 아직 있나요?", [...all], true)).toMatchObject({ code: "ko", switched: true }));
  it("keeps language on low-confidence code-switch", () => expect(chooseLanguage("vi", "auto", "ok thanks", [...all], true).code).toBe("vi"));
  it("manual choice wins over detection", () => expect(chooseLanguage("ur", "customer", "Is this available?", [...all], true).code).toBe("ur"));
  it("ignores languages the dealer hasn't enabled", () => expect(chooseLanguage("en", "auto", "이 차 아직 있나요?", ["en", "es"], true).code).toBe("en"));
});
describe("safe translation", () => {
  const base = "2022 Honda Accord, listed at $24,500, VIN 1HGCV1F30NA000001, stock #A123.";
  const names = ["Honda", "Accord"];
  it("accepts when numbers, VIN and names survive", () => expect(safeTranslate(base, "2022 Honda Accord，标价 $24,500，VIN 1HGCV1F30NA000001，库存号 #A123。", names)).not.toBeNull());
  it("rejects a changed price", () => expect(safeTranslate(base, "2022 Honda Accord，标价 $23,500，VIN 1HGCV1F30NA000001，#A123", names)).toBeNull());
  it("rejects a translated brand name", () => expect(safeTranslate(base, "2022 本田 雅阁，$24,500，VIN 1HGCV1F30NA000001，#A123", names)).toBeNull());
  it("rejects added numbers (e.g. a rate)", () => expect(safeTranslate("Our finance team handles details.", "Nuestro equipo ofrece 3.9%.", [])).toBeNull());
});
describe("speech", () => {
  it("never advertised without a connected provider", () => expect(speechAvailable("en", false)).toBe(false));
  it("Urdu, Punjabi and Cantonese aren't offered even when connected", () => { expect(speechAvailable("ur", true)).toBe(false); expect(speechAvailable("pa", true)).toBe(false); expect(speechAvailable("yue", true)).toBe(false); });
  it("Urdu and Arabic are right-to-left", () => { expect(langOf("ur").dir).toBe("rtl"); expect(langOf("ar").dir).toBe("rtl"); });
});
import { extract } from "./road";
describe("human request in other languages", () => {
  it.each(["我想找真人", "직원과 이야기하고 싶어요", "أريد التحدث مع موظف", "مجھے انسان سے بات کرنی ہے", "Je veux parler à un vendeur"])("%s", (m) =>
    expect(extract(m, { stage: "discovery", language: "en", facts: {}, declined: [], completed: {} }).intents.human).toBe(true));
});
