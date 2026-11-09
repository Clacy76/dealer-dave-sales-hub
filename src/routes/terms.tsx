import { createFileRoute } from "@tanstack/react-router";
import { LegalReviewDraft } from "@/components/LegalReviewDraft";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [
    { title: "Terms review required — DealerIQ staging" },
    { name: "description", content: "Unapproved staging placeholder for DealerIQ terms review; not operative terms of use." },
    { property: "og:title", content: "DealerIQ terms — review required" },
    { property: "og:description", content: "Terms await owner and legal approval; nothing has been published." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: () => <LegalReviewDraft kind="terms" />,
});