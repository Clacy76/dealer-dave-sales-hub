import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "DealerIQ administration" },
      { name: "description", content: "Platform-level management of DealerIQ dealerships." },
      { property: "og:title", content: "DealerIQ administration" },
      { property: "og:description", content: "Platform administration." },
    ],
  }),
  component: ()=><Navigate to="/super-admin" replace/>,
});
