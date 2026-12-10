import type { Database } from "@/integrations/supabase/types";
import { isDealerManager } from "@/lib/team/roles";

export type DealershipRole = Database["public"]["Enums"]["dealership_role"];

export const ROLE_LABELS: Record<DealershipRole, string> = {
  owner: "Owner",
  general_manager: "General Manager",
  general_sales_manager: "General Sales Manager",
  sales_manager: "Sales Manager",
  finance_manager: "Finance Manager",
  consultant: "Sales Consultant",
  inventory_staff: "Inventory / Printing",
};

export type ModuleStatus = "Working" | "Needs Configuration" | "Blocked" | "Planned";

export type ModuleInfo = {
  slug: string;
  label: string;
  phase: number;
  status: ModuleStatus;
  summary: string;
};

/** Dealership workspace modules, in the navigation order from the specification. */
export const DEALERSHIP_MODULES: ModuleInfo[] = [
  { slug: "inventory", label: "Inventory", phase: 2, status: "Working", summary: "Vehicle photo cards, filters, photo gallery, manual entry, CSV upload with column mapping, import history, and safe re-imports with permanent vehicle IDs." },
  { slug: "qr-print", label: "QR & Print", phase: 3, status: "Needs Configuration", summary: "Inventory & Print Portal: independent versioned stickers, Letter PDFs and QR exports. Production printing requires verified existing DealerIQ destinations; portal public tokens are not used." },
  { slug: "leads", label: "Leads", phase: 6, status: "Working", summary: "Lead records with search, status and assignment; every change is logged." },
  { slug: "conversations", label: "Conversations", phase: 4, status: "Needs Configuration", summary: "Inbox with logged message history, internal notes, assignment and staff takeover. Texting/email and D.A.I.V.E. auto-replies are not connected." },
  { slug: "appointments", label: "Appointments", phase: 6, status: "Planned", summary: "Salespeople schedule appointments on My Day (real records). Team calendar, business-hours and conflict checks not built." },
  { slug: "deals", label: "Deal Desk", phase: 10, status: "Working", summary: "Multi-pencil worksheet with taxes, fees, trades and payments (estimates), manager approval and deal status. Lease and F&I menus not built." },
  { slug: "finance", label: "Finance", phase: 9, status: "Needs Configuration", summary: "Lender profiles work. Credit applications and lender submission are switched off until a compliant provider, consent and security review are approved." },
  { slug: "follow-up", label: "Follow-Up", phase: 7, status: "Needs Configuration", summary: "D.A.I.V.E. follow-up cadences, consent, opt-out, quiet hours and queue are built (D.A.I.V.E. Follow-Up page). Texts and emails stay unsent until a provider is connected and approved." },
  { slug: "reports", label: "Reports", phase: 12, status: "Planned", summary: "Inventory health, QR activity, D.A.I.V.E. analytics, leads, appointments, and confirmed sales from actual records." },
  { slug: "integrations", label: "Integrations", phase: 2, status: "Needs Configuration", summary: "Inventory feed setup works (HTTPS CSV/JSON/XML pulls, signed webhooks, owner approval, run history). Provider-specific vAuto/CDK/Tekion access, SFTP, CRM/DMS and messaging still need configuration." },
];

export const CONSULTANT_MODULES: ModuleInfo[] = [
  { slug: "leads", label: "My Leads", phase: 6, status: "Planned", summary: "Customers assigned to you or referred through your card." },
  { slug: "conversations", label: "Conversations", phase: 4, status: "Planned", summary: "Your D.A.I.V.E. conversations and takeovers." },
  { slug: "appointments", label: "Appointments", phase: 6, status: "Planned", summary: "Your test drives and visits." },
  { slug: "deals", label: "Deals", phase: 10, status: "Planned", summary: "Your deals moving through the road to a sale." },
  { slug: "inventory", label: "Inventory", phase: 2, status: "Working", summary: "Browse and share vehicles with your attribution." },
  { slug: "card", label: "My Digital Card", phase: 5, status: "Working", summary: "Your public card, personal QR, vCard, and lanyard badge." },
  { slug: "academy", label: "Academy", phase: 8, status: "Needs Configuration", summary: "Course browsing and deep links work; progress, certificates and assignments need an authorized Academy connection." },
];

export const isManager = (roles: DealershipRole[]) => isDealerManager(roles);
