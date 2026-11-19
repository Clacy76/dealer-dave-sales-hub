// Dealer-specific onboarding content for Volkswagen of Richardson.
// Commercial terms are intentionally absent: they live only in the signed DealerIQ VIP offer/agreement.
export const DEALER_NAME = "Volkswagen of Richardson";
export const FORMS_VERSION = "2026-11-11.v1";
export const VIP_REDEEM_URL = "https://dealeriq.co/vip";

export type ChecklistItem = { id: string; group: string; title: string; detail: string; owner: string; status: "Open" | "Blocked" };
export const CHECKLIST: ChecklistItem[] = [
  { id: "vip", group: "Agreement", title: "Redeem the VIP access code", detail: "Enter the code Curtis sends you and your dealership work email at dealeriq.co/vip. Review the terms shown there before signing.", owner: "Dealer authorized signer", status: "Open" },
  { id: "agreement", group: "Agreement", title: "Sign the DealerIQ Dealer Agreement", detail: "Signed electronically through the VIP flow, or print the form below for review first.", owner: "Dealer authorized signer", status: "Open" },
  { id: "feed-auth", group: "Inventory feed", title: "Sign the Inventory Feed Authorization", detail: "Names the feed provider, exact source and read-only scope. No feed is requested or fetched before this is signed and a window is confirmed.", owner: "Dealer signer + inventory contact", status: "Open" },
  { id: "window", group: "Inventory feed", title: "Confirm the three-hour setup window", detail: "Date, start/end (Central time), dealer and provider contacts on call.", owner: "Dealer inventory contact", status: "Open" },
  { id: "admin", group: "Dealer admin", title: "Create the dealership workspace and owner invite", detail: "DealerIQ creates the dealership after the agreement is signed and emails a single-use invite to the named dealer admin.", owner: "DealerIQ (Curtis)", status: "Blocked" },
  { id: "staff", group: "Staff", title: "Invite managers and salespeople", detail: "Dealer admin sends invites from Team. Each person signs in with their own email.", owner: "Dealer admin", status: "Blocked" },
  { id: "qr", group: "QR printing", title: "Print test QR stickers", detail: "After inventory loads, print one test sticker per printer (HP laser, Epson, Phomemo) and scan it.", owner: "Inventory manager", status: "Blocked" },
  { id: "dave", group: "D.A.I.V.E. testing", title: "Run Test D.A.I.V.E.", detail: "Open Test D.A.I.V.E., scan a sticker, ask about the car, a different vehicle and an appointment. Confirm the dealership name is correct.", owner: "Sales manager", status: "Blocked" },
];

const SIG = (role: string) => `\n\n${role}\nPrinted name: ______________________________   Title: ______________________\nSignature: _________________________________   Date: ___________________\nEmail: ____________________________________\n`;

export const AGREEMENT_FORM = {
  title: "DealerIQ Dealer Agreement — Review Copy",
  body: `Dealer: ${DEALER_NAME}\nDealer legal entity: ______________________________________\nAddress: _________________________________________________\nForm version: ${FORMS_VERSION}\n\nCOMMERCIAL TERMS\nMonthly fee, setup fee, term and start date are set ONLY by the DealerIQ VIP offer presented at dealeriq.co/vip and the electronically signed agreement. This review copy contains no pricing.\n\n1. Services. DealerIQ provides inventory, vehicle QR, digital card, Dave customer assistant and CRM tools as enabled for the dealership. Features labeled beta, test or not enabled are not part of the delivered service until enabled in writing.\n2. Dealer data. The dealership owns its inventory, customer and lead data. DealerIQ processes it only to provide the service, keeps it isolated to the dealership, and returns or deletes it on termination as required by law.\n3. AI disclosure. Dave is an AI assistant. It does not approve credit, quote binding prices or payments, or make lender decisions. Customers are told they are speaking with AI.\n4. Customer consent. Contact and follow-up only with the customer's affirmative consent. No credit pull without the customer's explicit written authorization.\n5. Accounts and access. Each user has an individual login. The dealer admin controls staff roles and must remove departed staff promptly.\n6. Legal review. This form is a draft pending counsel review; the electronically executed agreement governs.${SIG("DEALER AUTHORIZED SIGNER")}${SIG("DEALERIQ")}`,
};

export const FEED_FORM = {
  title: "Inventory Feed Authorization",
  body: `Dealer: ${DEALER_NAME}\nForm version: ${FORMS_VERSION}\n\nThe dealer authorizes DealerIQ to receive a READ-ONLY copy of its vehicle inventory for display, QR stickers and the Dave assistant.\n\nFeed provider: ______________________________________\nProvider technical contact (name / phone / email): _____________________________\nSource / file name / delivery method: __________________________________________\nFormat:  [ ] CSV   [ ] XML   [ ] API   [ ] Other: ________\nFrequency: ____________________   Full snapshot [ ]   Changes only [ ]\n\nAUTHORIZED FIELDS (check all)\n[ ] VIN  [ ] Stock #  [ ] Year/Make/Model/Trim  [ ] Mileage  [ ] Price (publish? Y / N)\n[ ] Options/features  [ ] Photos (dealer holds rights: Y / N)  [ ] Status/availability\n\nNOT AUTHORIZED: DMS write-back, customer records, credit, deal or finance data.\n\nSetup window (Central time): Date ____________ Start ______ End ______ (about 3 hours)\nDealer on-call contact: ________________________  Emergency stop contact: ____________________\n\nCredentials are delivered only through a secure channel agreed in advance — never by email, text or chat. The dealer may revoke this authorization at any time by written notice; DealerIQ stops intake on receipt.${SIG("DEALER AUTHORIZED SIGNER")}${SIG("DEALER INVENTORY / DMS CONTACT")}`,
};

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
