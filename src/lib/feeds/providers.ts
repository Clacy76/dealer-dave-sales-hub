export type ProviderId = "vauto" | "cdk" | "tekion" | "custom";
export type Transport = "https_pull" | "webhook_push" | "sftp" | "manual_file";
export type AdapterStatus = "Working" | "Needs Configuration" | "Blocked" | "Planned";

export const TRANSPORTS: { id: Transport; label: string; status: AdapterStatus; note: string }[] = [
  { id: "https_pull", label: "Scheduled HTTPS pull (CSV, JSON or XML)", status: "Working", note: "We fetch a feed URL on a schedule with the credential you supply." },
  { id: "webhook_push", label: "Provider pushes to our webhook", status: "Working", note: "Signed deliveries only (HMAC-SHA256, 5-minute window, one-time delivery IDs)." },
  { id: "manual_file", label: "Upload a file", status: "Working", note: "Use Inventory → Import CSV for one-off files." },
  { id: "sftp", label: "SFTP file drop", status: "Blocked", note: "Not available yet: our servers can't open SFTP connections. Ask the provider for an HTTPS export instead." },
];

/** No provider API is assumed. Each provider stays "Needs Configuration" until real access is verified. */
export const PROVIDERS: { id: ProviderId; name: string; status: AdapterStatus; summary: string; ask: string[] }[] = [
  { id: "vauto", name: "vAuto (Cox Automotive)", status: "Needs Configuration", summary: "No verified vAuto API access yet. vAuto can usually send an inventory export file to a third party you authorize.", ask: ["Ask your vAuto rep to send an inventory export to DealerIQ", "Request an HTTPS URL (CSV or XML) with a username/password or token", "Confirm your vAuto dealer ID and which rooftop is included"] },
  { id: "cdk", name: "CDK Global", status: "Needs Configuration", summary: "CDK data access needs a CDK-approved partner arrangement. We don't have one verified, so use an export from your inventory or website provider for now.", ask: ["Ask CDK (or your website provider) for an authorized inventory export", "Get an HTTPS feed URL and credential, or ask them to push to our webhook", "Confirm the dealer/store ID"] },
  { id: "tekion", name: "Tekion", status: "Needs Configuration", summary: "Tekion partner API access is not verified. Ask Tekion for an inventory export or a partner integration.", ask: ["Ask Tekion support for an inventory export to a third party", "Get an HTTPS URL or webhook delivery with signing", "Confirm the dealership ID"] },
  { id: "custom", name: "Other / custom feed", status: "Working", summary: "Any HTTPS CSV, JSON or XML inventory feed you're authorized to use, or signed webhook pushes.", ask: ["Feed URL (https)", "Credential type: none, bearer token, basic login, or custom header", "A sample file if available"] },
];
