import { describe, expect, it } from "vitest";
import { shouldAutoWelcome, WELCOME_COPY } from "./welcome";
import video from "@/assets/scan-ask-drive.mp4.asset.json";

const first = { stored: null, authLoading: false, signedIn: false, hasShopperData: false };
describe("customer first-launch welcome", () => {
  it("shows on a first open of the customer app", () => expect(shouldAutoWelcome(first)).toBe(true));
  it("stays away after it was finished or skipped", () => {
    expect(shouldAutoWelcome({ ...first, stored: "done" })).toBe(false);
    expect(shouldAutoWelcome({ ...first, stored: "skipped" })).toBe(false);
  });
  it("never opens by itself for staff or returning signed-in customers", () => expect(shouldAutoWelcome({ ...first, signedIn: true })).toBe(false));
  it("never opens for a returning customer who already has a shortlist on this device", () => expect(shouldAutoWelcome({ ...first, hasShopperData: true })).toBe(false));
  it("waits until sign-in state is known", () => expect(shouldAutoWelcome({ ...first, authLoading: true })).toBe(false));
  it("uses the approved wording in English and has Spanish for every line", () => {
    expect(WELCOME_COPY.en.title).toBe("Hi, welcome to Dealer IQ!");
    expect(WELCOME_COPY.en.body).toBe("Scan the vehicle, ask DAVE your questions, and request a test drive. A salesperson will bring you the keys.");
    expect(Object.keys(WELCOME_COPY.es)).toEqual(Object.keys(WELCOME_COPY.en));
  });
  it("plays the stored app video, not an expiring link", () => {
    expect(video.url).toMatch(/^\/__l5e\/assets-v1\/[0-9a-f-]+\/scan-ask-drive\.mp4$/);
    expect(video.size).toBe(17386241);
  });
});
