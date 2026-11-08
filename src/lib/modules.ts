import type { Database } from "@/integrations/supabase/types";

export type DealershipRole = Database["public"]["Enums"]["dealership_role"];

export const ROLE_LABELS: Record<DealershipRole, string> = {
  owner: "Owner / Administrator",
  sales_manager: "Sales Manager",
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
  { slug: "leads", label: "Leads", phase: 6, status: "Planned", summary: "Lead table with filters and statuses, routing, assignment history, next actions, and the Dave conversation for each lead." },
  { slug: "conversations", label: "Conversations", phase: 4, status: "Planned", summary: "Dave conversations with staff takeover, pause, and resume. Conversation Flow Manager arrives in Phase 8." },
  { slug: "appointments", label: "Appointments", phase: 6, status: "Planned", summary: "Test drives and visits using real business hours and conflict checks." },
  { slug: "deals", label: "Deal Desk", phase: 10, status: "Planned", summary: "Road-to-a-sale tracker, deal structure, finance/lease payments, versioned proposals, manager approvals, and a Dave panel." },
  { slug: "finance", label: "Finance", phase: 9, status: "Planned", summary: "Credit applications, lenders, and rebates with eligibility dates and audit history. Lender submission needs a provider (Phase 11)." },
  { slug: "follow-up", label: "Follow-Up", phase: 7, status: "Planned", summary: "Automated email and SMS follow-up with consent, opt-out, quiet hours, and pause during staff takeover. Email and SMS need providers." },
  { slug: "reports", label: "Reports", phase: 12, status: "Planned", summary: "Inventory health, QR activity, Dave analytics, leads, appointments, and confirmed sales from actual records." },
  { slug: "integrations", label: "Integrations", phase: 2, status: "Needs Configuration", summary: "Inventory feed setup works (HTTPS CSV/JSON/XML pulls, signed webhooks, owner approval, run history). Provider-specific vAuto/CDK/Tekion access, SFTP, CRM/DMS and messaging still need configuration." },
];

export const CONSULTANT_MODULES: ModuleInfo[] = [
  { slug: "leads", label: "My Leads", phase: 6, status: "Planned", summary: "Customers assigned to you or referred through your card." },
  { slug: "conversations", label: "Conversations", phase: 4, status: "Planned", summary: "Your Dave conversations and takeovers." },
  { slug: "appointments", label: "Appointments", phase: 6, status: "Planned", summary: "Your test drives and visits." },
  { slug: "deals", label: "Deals", phase: 10, status: "Planned", summary: "Your deals moving through the road to a sale." },
  { slug: "inventory", label: "Inventory", phase: 2, status: "Working", summary: "Browse and share vehicles with your attribution." },
  { slug: "card", label: "My Digital Card", phase: 5, status: "Planned", summary: "Your public card, personal QR, vCard, and lanyard badge." },
  { slug: "academy", label: "Academy", phase: 8, status: "Needs Configuration", summary: "Training, quizzes, and certifications from DealerIQ Academy via an authorized integration." },
];

export const isManager = (roles: DealershipRole[]) => roles.some((r) => r === "owner" || r === "sales_manager");
