import { describe, it, expect } from "vitest";
import { advance, defaultConfig, extract, safeRewrite, validateConfig, baseReply, type State } from "./road";

const cfg = defaultConfig("QA Motors");
const s0: State = { stage: "greet", language: "en", facts: {}, declined: [], completed: {} };
const run = (msgs: string[], c = cfg) => msgs.reduce((st, m) => advance(c, st, m), s0 as State);

describe("road to the sale", () => {
  it("walks the full path QR → trade → test drive → contact → handoff", () => {
    const st = run(["Looks sharp, I need room for kids", "Mostly safety and space", "Thanks", "Yes, trade my 2017 Honda Civic with 64,000 miles, I owe about 6k", "Probably finance", "Can I test drive it Saturday at 10am?", "Sure, 214-555-0101, yes you can text me"]);
    expect(st.facts.trade).toMatchObject({ year: 2017, make: "honda", model: "Civic", mileage: 64000, payoff: 6000 });
    expect(st.facts.payment).toBe("finance");
    expect(st.facts.testDrive).toMatchObject({ wanted: true, when: "Saturday at 10am" });
    expect(st.facts.contactConsent).toBe(true);
    expect(st.stage).toBe("handoff");
  });
  it("skips trade when declined and never asks again", () => {
    let st = advance(cfg, { ...s0, stage: "trade", completed: { greet: "x", discovery: "x", vehicle: "x" } }, "No trade, just buying");
    expect(st.declined).toContain("trade");
    st = advance(cfg, st, "ok");
    expect(st.stage).not.toBe("trade");
  });
  it("disabled optional stages are skipped", () => {
    const c = { ...cfg, stages: cfg.stages.map((s) => (s.key === "trade" || s.key === "payment" ? { ...s, enabled: false } : s)) };
    const st = advance(c, { ...s0, stage: "vehicle", completed: { greet: "x", discovery: "x" } }, "nice");
    expect(st.stage).toBe("test_drive");
  });
  it("customer can ask for a human at any point", () => {
    expect(advance(cfg, s0, "can I talk to a real person").stage).toBe("handoff");
    expect(advance(cfg, s0, "quiero hablar con una persona").stage).toBe("handoff");
  });
  it("an unanswered question is asked once more, then skipped", () => {
    const base = { ...s0, stage: "payment" as const, completed: { greet: "x", discovery: "x", vehicle: "x", trade: "x" } };
    let st = advance(cfg, base, "hmm nice");
    expect(st.stage).toBe("payment");
    st = advance(cfg, st, "cool");
    expect(st.declined).toContain("payment");
    expect(st.stage).not.toBe("payment");
  });
  it("test drive intent jumps ahead", () => expect(advance(cfg, s0, "I want to test drive it tomorrow").stage).toBe("test_drive"));
  it("contact without a yes is not consent", () => expect(extract("214-555-0101", { ...s0, stage: "contact" }).facts.contactConsent).toBeUndefined());
  it("switches to Spanish when bilingual", () => {
    const st = advance(cfg, s0, "Hola, me gusta este carro");
    expect(st.language).toBe("es");
    expect(baseReply(cfg, st, { dealer: "QA", vehicle: null, slots: "" }, false)).toMatch(/[áéíóú¿]/);
  });
  it("stays English when bilingual is off", () => expect(advance({ ...cfg, bilingual: false }, s0, "Hola, me gusta").language).toBe("en"));
});

describe("safety", () => {
  it("AI wording cannot add numbers or promises", () => {
    expect(safeRewrite("Listed at $20,000.", "Listed at $18,500 today!")).toBe("Listed at $20,000.");
    expect(safeRewrite("Our finance team handles it.", "You're pre-approved!")).toBe("Our finance team handles it.");
    expect(safeRewrite("Your trade will be reviewed.", "Your trade is worth a lot")).toBe("Your trade will be reviewed.");
    expect(safeRewrite("Listed at $20,000.", "It's listed at $20,000 — want details?")).toBe("It's listed at $20,000 — want details?");
  });
  it("config must disclose AI and keep required steps", () => {
    expect(validateConfig(cfg)).toEqual([]);
    expect(validateConfig({ ...cfg, disclosure: "Hi there" }).length).toBe(1);
    expect(validateConfig({ ...cfg, stages: cfg.stages.map((s) => (s.key === "handoff" ? { ...s, enabled: false } : s)) }).length).toBe(1);
    expect(validateConfig({ ...cfg, stages: cfg.stages.map((s) => (s.key === "payment" ? { ...s, template: "You're pre-approved at 2.9%" } : s)) }).length).toBe(1);
  });
});
