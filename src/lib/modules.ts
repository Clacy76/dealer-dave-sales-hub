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
  { slug: "inventory", label: "Inventory", phase: 2, status: "Planned", summary: "Manual entry, CSV upload with column mapping, scheduled feeds, and safe re-imports with permanent vehicle IDs." },
  { slug: "qr-print", label: "QR & Print", phase: 3, status: "Planned", summary: "Permanent vehicle QR codes, window labels, badges, signs, and actual-size print batches." },
  { slug: "leads", label: "Leads", phase: 6, status: "Planned", summary: "Captured customers, routing, assignment history, and next actions." },
  { slug: "conversations", label: "Conversations", phase: 4, status: "Planned", summary: "Dave conversations with staff takeover, pause, and resume." },
  { slug: "appointments", label: "Appointments", phase: 6, status: "Planned", summary: "Test drives and visits using real business hours and conflict checks." },
  { slug: "deals", label: "Deals", phase: 10, status: "Planned", summary: "The 12-stage road to a sale with approvals and evidence." },
  { slug: "reports", label: "Reports", phase: 12, status: "Planned", summary: "Inventory health, QR activity, leads, appointments, and confirmed sales from actual records." },
  { slug: "integrations", label: "Integrations", phase: 2, status: "Planned", summary: "Inventory feeds, CRM/DMS, messaging, and transaction providers with sync status." },
];

export const CONSULTANT_MODULES: ModuleInfo[] = [
  { slug: "leads", label: "My Leads", phase: 6, status: "Planned", summary: "Customers assigned to you or referred through your card." },
  { slug: "conversations", label: "Conversations", phase: 4, status: "Planned", summary: "Your Dave conversations and takeovers." },
  { slug: "appointments", label: "Appointments", phase: 6, status: "Planned", summary: "Your test drives and visits." },
  { slug: "deals", label: "Deals", phase: 10, status: "Planned", summary: "Your deals moving through the road to a sale." },
  { slug: "inventory", label: "Inventory", phase: 2, status: "Planned", summary: "Browse and share vehicles with your attribution." },
  { slug: "card", label: "My Digital Card", phase: 5, status: "Planned", summary: "Your public card, personal QR, vCard, and lanyard badge." },
  { slug: "academy", label: "Academy", phase: 8, status: "Needs Configuration", summary: "Training, quizzes, and certifications from DealerIQ Academy via an authorized integration." },
];

export const isManager = (roles: DealershipRole[]) => roles.some((r) => r === "owner" || r === "sales_manager");
