// Documentation hub catalog: guides, quick starts and searchable topics.
// Audience gating is a convenience; it is not a security boundary (PDFs are static files).
import salesPdf from "@/assets/manuals/1-Salesperson-Guide.pdf.asset.json";
import ownerPdf from "@/assets/manuals/2-Owner-Manager-Guide.pdf.asset.json";
import invPdf from "@/assets/manuals/3-Inventory-Print-Guide.pdf.asset.json";
import custPdf from "@/assets/manuals/4-Customer-Experience-Guide.pdf.asset.json";
import adminPdf from "@/assets/manuals/5-Platform-Admin-Guide.pdf.asset.json";
import { isDealerManager } from "@/lib/team/roles";
import dealPdf from "@/assets/manuals/6-Deal-Desk-Finance-Guide.pdf.asset.json";
import dDesk from "@/assets/docs-shots/dealeriq-2-deal-desk.webp.asset.json";
import dPencil from "@/assets/docs-shots/dealeriq-2-pencil-worksheet.webp.asset.json";
import dLenders from "@/assets/docs-shots/dealeriq-2-lenders-main.webp.asset.json";
import dPaper from "@/assets/docs-shots/dealeriq-2-deal-paperwork.webp.asset.json";
import dStips from "@/assets/docs-shots/dealeriq-2-deal-stipulations.webp.asset.json";
import dDave from "@/assets/docs-shots/dealeriq-2-dave-deal-assistant.webp.asset.json";
import dActions from "@/assets/docs-shots/dealeriq-2-deal-actions.webp.asset.json";
import shotsZip from "@/assets/manuals/DealerIQ-2.0-Screenshots.zip.asset.json";
import sHome from "@/assets/docs-shots/consultant-home.webp.asset.json";
import sHandoffs from "@/assets/docs-shots/sales-handoffs.webp.asset.json";
import sLeads from "@/assets/docs-shots/leads.webp.asset.json";
import sCal from "@/assets/docs-shots/sales-calendar.webp.asset.json";
import sInv from "@/assets/docs-shots/sales-inventory.webp.asset.json";
import sCard from "@/assets/docs-shots/sales-profile-card.webp.asset.json";
import sTeam from "@/assets/docs-shots/team.webp.asset.json";
import sSettings from "@/assets/docs-shots/settings.webp.asset.json";
import sStudio from "@/assets/docs-shots/dave-studio.webp.asset.json";
import sTest from "@/assets/docs-shots/test-dave.webp.asset.json";
import sOffers from "@/assets/docs-shots/offers.webp.asset.json";
import sFollow from "@/assets/docs-shots/follow-up.webp.asset.json";
import sImport from "@/assets/docs-shots/inventory-import.webp.asset.json";
import sDetail from "@/assets/docs-shots/inventory-detail.webp.asset.json";
import sPrint from "@/assets/docs-shots/print-qr.webp.asset.json";
import sSign from "@/assets/docs-shots/signage.webp.asset.json";
import sFeeds from "@/assets/docs-shots/integrations.webp.asset.json";
import sAi from "@/assets/docs-shots/ai-team.webp.asset.json";
import mCard from "@/assets/docs-shots/m-card.webp.asset.json";
import mSign from "@/assets/docs-shots/m-signage-dave.webp.asset.json";
import mQr from "@/assets/docs-shots/m-customer-regal-qr.webp.asset.json";

export type Audience = "sales" | "manager" | "inventory" | "everyone" | "platform";
export type DocStatus = "Working" | "Beta" | "Test mode" | "Needs setup" | "Not enabled";
export type ToolPath =
  | "/d/$dealershipId" | "/d/$dealershipId/team" | "/d/$dealershipId/settings" | "/d/$dealershipId/dave" | "/d/$dealershipId/test-dave"
  | "/d/$dealershipId/offers" | "/d/$dealershipId/deals" | "/d/$dealershipId/lenders" | "/d/$dealershipId/stips" | "/d/$dealershipId/follow-up" | "/d/$dealershipId/leads" | "/d/$dealershipId/calendar"
  | "/d/$dealershipId/inventory" | "/d/$dealershipId/inventory/import" | "/d/$dealershipId/print" | "/d/$dealershipId/signage"
  | "/d/$dealershipId/integrations" | "/d/$dealershipId/ai-team" | "/d/$dealershipId/inventory-manager"
  | "/c/$dealershipId" | "/c/$dealershipId/handoffs" | "/c/$dealershipId/calendar" | "/c/$dealershipId/inventory" | "/c/$dealershipId/profile" | "/c/$dealershipId/ai-team";

export type Guide = { id: string; title: string; summary: string; audience: Audience[]; url: string; pages: number };
export const GUIDES: Guide[] = [
  { id: "sales", title: "Salesperson Guide", summary: "Home, Assistant, D.A.I.V.E. handoffs, leads, appointments, inventory and your digital card.", audience: ["sales", "manager"], url: salesPdf.url, pages: 24 },
  { id: "owner", title: "Owner & Manager Guide", summary: "Admin setup, team access, D.A.I.V.E., Test D.A.I.V.E., offers, follow-up and Deal Desk.", audience: ["manager"], url: ownerPdf.url, pages: 26 },
  { id: "inventory", title: "Inventory & Print Guide", summary: "Adding and importing vehicles, feeds, photos, stickers, vehicle QR and signage.", audience: ["inventory", "manager"], url: invPdf.url, pages: 20 },
  { id: "customer", title: "Customer Experience Guide", summary: "What shoppers see: vehicle QR, D.A.I.V.E. by text or voice, signage, digital cards.", audience: ["everyone"], url: custPdf.url, pages: 12 },
  { id: "deal", title: "Deal Desk & Finance Guide", summary: "Pencils, payment matrix, D.A.I.V.E. deal assistant, lenders, paperwork, stips — with lender and compliance limits.", audience: ["manager"], url: dealPdf.url, pages: 22 },
  { id: "platform", title: "Platform Admin Guide", summary: "Platform administration and administrator access.", audience: ["platform"], url: adminPdf.url, pages: 11 },
];
export const SCREENSHOTS_ZIP = shotsZip.url;

export type Topic = { id: string; title: string; category: string; status: DocStatus; audience: Audience[]; summary: string; steps: string[]; tool?: ToolPath; image?: string; phone?: boolean; keywords: string };
export const TOPICS: Topic[] = [
  { id: "admin-setup", title: "Admin setup checklist", category: "Admin setup", status: "Working", audience: ["manager"], summary: "Complete once so your team, D.A.I.V.E. and customers see accurate dealership information.", steps: ["Settings: confirm dealership name, contacts, colors and Assistant name.", "Sales Team: invite staff with the right roles.", "Rates & incentives: enter current offers.", "Agent Studio: set D.A.I.V.E.'s greeting and tone.", "Test D.A.I.V.E.: try vehicle QR codes before printing."], tool: "/d/$dealershipId/settings", image: sSettings.url, keywords: "settings setup onboarding colors name" },
  { id: "team", title: "Invite staff and change roles", category: "Admin setup", status: "Working", audience: ["manager"], summary: "Single-use, expiring invitations; confirmed and audited role changes. The last owner cannot be removed.", steps: ["Open Sales Team.", "Enter email, choose a role, send the invitation.", "Use the row menu to change role or deactivate, then confirm."], tool: "/d/$dealershipId/team", image: sTeam.url, keywords: "team invite role deactivate permissions users staff" },
  { id: "inventory-import", title: "Add or import vehicles", category: "Inventory & feeds", status: "Working", audience: ["inventory", "manager"], summary: "CSV imports match by VIN then stock, record conflicts and never delete or mark cars sold.", steps: ["Open Import and choose a CSV.", "Check column matching.", "Preview, then commit."], tool: "/d/$dealershipId/inventory/import", image: sImport.url, keywords: "csv import add vehicle vin stock upload" },
  { id: "feeds", title: "Inventory feeds", category: "Inventory & feeds", status: "Not enabled", audience: ["inventory", "manager"], summary: "Automatic provider feeds stay off until signed feed permission and security checks are complete. Use CSV import meanwhile.", steps: ["Open Integrations to review providers.", "Owner approves a feed source once permission is signed."], tool: "/d/$dealershipId/integrations", image: sFeeds.url, keywords: "feed dealersync provider sync automatic" },
  { id: "vehicle-qr", title: "Vehicle QR codes and photos", category: "QR & printing", status: "Working", audience: ["inventory", "manager", "sales"], summary: "Each vehicle keeps a permanent QR link. Only approved photos and publicly visible prices appear to customers.", steps: ["Open a vehicle.", "Approve photos and set public visibility.", "Copy, download or print its QR."], tool: "/d/$dealershipId/inventory", image: sDetail.url, keywords: "qr code vehicle photo price permanent sticker" },
  { id: "print", title: "Design and print stickers", category: "QR & printing", status: "Working", audience: ["inventory", "manager"], summary: "Starter designs, editable colors and photo backgrounds, versioned templates and exact print snapshots.", steps: ["Open Print and pick a starter design.", "Edit and publish the template.", "Select vehicles and print; choose label size in your printer dialog."], tool: "/d/$dealershipId/print", image: sPrint.url, keywords: "print sticker addendum label printer phomemo epson hp" },
  { id: "signage", title: "Signage QR codes", category: "QR & printing", status: "Test mode", audience: ["inventory", "manager"], summary: "Showroom and service-lane signs open D.A.I.V.E. without assuming a car.", steps: ["Open Signage & General QR Codes.", "Choose a design and destination.", "Print and place the sign."], tool: "/d/$dealershipId/signage", image: sSign.url, keywords: "signage sign poster service lane showroom general qr" },
  { id: "card", title: "Salesperson digital card", category: "Digital cards", status: "Working", audience: ["sales", "manager"], summary: "Your card QR connects customers to you and keeps lead attribution. Transcripts are shared only with customer consent.", steps: ["Open My Card & Profile.", "Check your photo and contact details.", "Show or share your card QR."], tool: "/c/$dealershipId/profile", image: sCard.url, keywords: "business card digital card profile attribution" },
  { id: "card-customer", title: "What customers see on your card", category: "Digital cards", status: "Working", audience: ["everyone"], summary: "A clean card with a consent-based contact form.", steps: ["Customer scans your card QR.", "They may chat with D.A.I.V.E. or send a request with consent."], image: mCard.url, phone: true, keywords: "card customer view consent" },
  { id: "dave", title: "Customer D.A.I.V.E.: text and voice", category: "D.A.I.V.E.", status: "Beta", audience: ["everyone"], summary: "Text chat works. Hands-free voice is beta and not verified on real phones. Payments are illustrative, with approved credit, subject to lender approval.", steps: ["Customer scans a vehicle QR.", "Chooses Text chat or Talk to D.A.I.V.E.", "D.A.I.V.E. answers from verified facts and offers a person when asked."], image: mQr.url, phone: true, keywords: "dave chat voice text spanish customer payment credit" },
  { id: "dave-studio", title: "Agent Studio (D.A.I.V.E. settings)", category: "D.A.I.V.E.", status: "Beta", audience: ["manager"], summary: "Set D.A.I.V.E.'s name, greeting, tone and language.", steps: ["Open Agent Studio.", "Edit greeting and tone.", "Save, then test with Test D.A.I.V.E."], tool: "/d/$dealershipId/dave", image: sStudio.url, keywords: "agent studio dave greeting tone language" },
  { id: "test-dave", title: "Test D.A.I.V.E. sandbox", category: "D.A.I.V.E.", status: "Test mode", audience: ["manager"], summary: "Staff-only page with every vehicle's QR, direct links and voice preview. Nobody is texted or emailed automatically.", steps: ["Open Test D.A.I.V.E.", "Preview a voice.", "Scan a vehicle QR or press Open here and ask questions."], tool: "/d/$dealershipId/test-dave", image: sTest.url, keywords: "test dave sandbox smoke voice preview" },
  { id: "signage-customer", title: "What customers see on a sign", category: "D.A.I.V.E.", status: "Test mode", audience: ["everyone"], summary: "Greeting and disclosures before chat starts; no car assumed.", steps: ["Customer scans a sign.", "Reads the disclosure and taps Start chat."], image: mSign.url, phone: true, keywords: "sign customer service waiting" },
  { id: "handoffs", title: "Claim a D.A.I.V.E. handoff", category: "Leads & appointments", status: "Working", audience: ["sales", "manager"], summary: "The first person to claim a handoff owns it. Contact customers only for what they consented to.", steps: ["Open Handoffs and read the transcript.", "Press Claim.", "Contact the customer, then Acknowledge."], tool: "/c/$dealershipId/handoffs", image: sHandoffs.url, keywords: "handoff claim acknowledge customer request person" },
  { id: "leads", title: "Leads and Road-to-Sale", category: "Leads & appointments", status: "Working", audience: ["sales", "manager"], summary: "Every customer has stage, vehicle of interest, conversation and next step.", steps: ["Open a lead.", "Update the stage.", "Book an appointment."], tool: "/d/$dealershipId/leads", image: sLeads.url, keywords: "lead customer stage road to sale crm" },
  { id: "appointments", title: "Appointments calendar", category: "Leads & appointments", status: "Working", audience: ["sales", "manager"], summary: "Weekly calendar of appointments.", steps: ["Open Calendar.", "Review today's appointments."], tool: "/c/$dealershipId/calendar", image: sCal.url, keywords: "appointment calendar schedule" },
  { id: "follow-up", title: "Follow-up queue", category: "Leads & appointments", status: "Not enabled", audience: ["manager"], summary: "Items are scheduled only. Automatic sending stays off until security and consent checks are approved.", steps: ["Open Follow-Up.", "Review scheduled items and act manually."], tool: "/d/$dealershipId/follow-up", image: sFollow.url, keywords: "follow up text email sms automatic" },
  { id: "ai-team", title: "AI Sales Team and Assistant", category: "AI Sales Team", status: "Beta", audience: ["sales", "manager", "inventory"], summary: "Your Assistant answers lookups and proposes actions you confirm. AI Team lists each helper's status.", steps: ["Ask the Assistant on your home page.", "Review the proposal.", "Press Confirm to save."], tool: "/d/$dealershipId/ai-team", image: sAi.url, keywords: "assistant ai team agents helper" },
  { id: "home", title: "Salesperson home", category: "Daily work", status: "Working", audience: ["sales"], summary: "Who needs you now, the customer's vehicle and quick actions.", steps: ["Check What needs me now.", "Use quick actions."], tool: "/c/$dealershipId", image: sHome.url, keywords: "home dashboard daily" },
  { id: "inventory-view", title: "Inventory (salesperson view)", category: "Daily work", status: "Working", audience: ["sales"], summary: "Search every vehicle; salespeople cannot edit, reprice or print.", steps: ["Search by year, make, model or stock."], tool: "/c/$dealershipId/inventory", image: sInv.url, keywords: "inventory search vehicles" },
  { id: "offers", title: "Rates, incentives and protection", category: "Deals", status: "Working", audience: ["manager"], summary: "Keep offers current. Special APR programs are checked by the system; customer D.A.I.V.E. does not quote financing from these lists.", steps: ["Open Rates & incentives.", "Add or update programs and products."], tool: "/d/$dealershipId/offers", image: sOffers.url, keywords: "rebate incentive apr rate warranty protection special" },
  { id: "deals", title: "Deal Desk and deal defaults", category: "Deals", status: "Working", audience: ["manager"], summary: "Owners and store admins start deals and set tax jurisdiction, doc/title fees, fee rules and the pencil disclosure. All figures are estimates.", steps: ["Open Deal Desk.", "Fill Deal defaults (managers) and Save defaults.", "Press Start deal and pick the lead and vehicle."], tool: "/d/$dealershipId/deals", image: dDesk.url, keywords: "deal desk defaults tax doc fee title disclosure start" },
  { id: "pencil", title: "Pencil a deal and use the payment matrix", category: "Deals", status: "Working", audience: ["manager"], summary: "Finance, cash or lease pencils with trade equity, products, fees and terms. Matrix APRs are what-ifs, not lender rates. Lease needs a verified residual, money factor and source.", steps: ["Choose Finance, Cash or Lease.", "Enter price, trade, products, fees and terms.", "Tap a matrix cell to try a term/APR.", "Save deal — every saved pencil is kept."], tool: "/d/$dealershipId/deals", image: dPencil.url, keywords: "pencil worksheet payment matrix calculator apr term trade equity lease finance cash" },
  { id: "deal-dave", title: "D.A.I.V.E. · Deal Assistant (staff)", category: "Deals", status: "Beta", audience: ["manager"], summary: "Ask for alternative pencils. D.A.I.V.E. changes only term, down payment and a stated APR, saves new pencils and never claims lender approval.", steps: ["Type a request such as “84 months with $5,000 down”.", "Press Ask.", "Review the new saved pencil."], image: dDave.url, keywords: "dave deal assistant ai pencil" },
  { id: "deal-actions", title: "Manager approval, F&I handoff, sold", category: "Deals", status: "Working", audience: ["manager"], summary: "Print pencil (marked not a contract), request manager approval, record F&I handoff, mark sold or lost. F&I is a status only — no F&I menu exists.", steps: ["Print pencil.", "Manager approval.", "F&I handoff.", "Mark sold or lost."], image: dActions.url, keywords: "approval f&i fi handoff sold lost print" },
  { id: "lenders", title: "Lenders (records only)", category: "Deals", status: "Needs setup", audience: ["manager", "sales"], summary: "Record lender partners, reps and program notes. No RouteOne, Dealertrack or lender connection is live; every lender shows “Not connected”. Only owners and store admins can edit.", steps: ["Open Lenders.", "Enter name, type, reps and notes.", "Press Add lender."], tool: "/d/$dealershipId/lenders", image: dLenders.url, keywords: "lender bank credit union routeone dealertrack connection finance" },
  { id: "paperwork", title: "Credit applications and contracts", category: "Deals", status: "Not enabled", audience: ["manager"], summary: "Status tracking only. Credit, e-signature and vault providers are not connected; nothing is submitted or signed and no SSN/DOB is collected.", steps: [], image: dPaper.url, keywords: "credit application contract e-signature contracting paperwork f&i" },
  { id: "stips", title: "Stipulations", category: "Deals", status: "Working", audience: ["manager"], summary: "Accept, reject or expire stips on file. The customer upload link is disabled pending security and legal review; reminders are not sent.", steps: ["Open the deal's Stipulations.", "Review each item and Accept or Reject."], tool: "/d/$dealershipId/stips", image: dStips.url, keywords: "stips stipulations documents proof income insurance" },
  { id: "academy", title: "DealerIQ Academy", category: "Academy", status: "Not enabled", audience: ["sales", "manager"], summary: "Academy is a separate product. The menu item is a placeholder and does not share data with DealerIQ 2.0.", steps: [], keywords: "academy training course" },
  { id: "privacy", title: "Privacy and permissions", category: "Privacy & permissions", status: "Working", audience: ["everyone"], summary: "Each dealership's data is separate and enforced by the system. Customers give consent before details are shared; no credit pulls; disclosures are drafts awaiting legal review.", steps: [], keywords: "privacy permissions consent data role security legal terms" },
];

export function audiencesFor(roles: readonly string[], isPlatformAdmin: boolean): Audience[] {
  const a = new Set<Audience>(["everyone"]);
  if (roles.includes("consultant")) a.add("sales");
  if (isDealerManager(roles)) a.add("manager");
  if (roles.includes("inventory_staff")) a.add("inventory");
  if (isPlatformAdmin) a.add("platform");
  return [...a];
}
export const visibleFor = <T extends { audience: Audience[] }>(items: T[], aud: Audience[]) => items.filter((i) => i.audience.some((x) => aud.includes(x)));
export function searchTopics(topics: Topic[], q: string): Topic[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return topics;
  return topics.filter((t) => { const hay = `${t.title} ${t.category} ${t.summary} ${t.keywords} ${t.steps.join(" ")}`.toLowerCase(); return terms.every((w) => hay.includes(w)); });
}
export const toolNeedsConsultant = (p: ToolPath) => p.startsWith("/c/");
