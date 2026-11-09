import { createFileRoute } from "@tanstack/react-router";
import { LegalReviewDraft } from "@/components/LegalReviewDraft";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [
    { title: "Privacy review required — DealerIQ staging" },
    { name: "description", content: "Unapproved staging placeholder for DealerIQ privacy review; not an active legal policy." },
    { property: "og:title", content: "DealerIQ privacy — review required" },
    { property: "og:description", content: "Owner and legal review required before customer launch." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: () => <LegalReviewDraft kind="privacy" />,
});