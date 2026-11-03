import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { isPlatformAdminQuery } from "@/lib/queries";
import { Denied, PageHeader } from "@/components/WorkspaceShell";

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
  component: Admin,
});

function Admin() {
  const { user } = useAuth();
  const admin = useQuery(isPlatformAdminQuery(user!.id));
  const list = useQuery({
    queryKey: ["admin-dealerships"],
    enabled: !!admin.data,
    queryFn: async () => {
      const { data, error } = await supabase.from("dealerships").select("id, name, dealer_type, timezone, created_at").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  if (admin.isLoading) return <p className="p-10 text-muted-foreground">Loading…</p>;
  if (!admin.data) return <Denied message="DealerIQ administration is limited to platform administrators." />;
  return (
    <main className="mx-auto max-w-5xl p-10">
      <PageHeader title="DealerIQ administration" description="All dealerships on the platform." />
      <ul className="divide-y rounded-lg border bg-card">
        {list.data?.map((d) => (
          <li key={d.id} className="flex justify-between p-4 text-sm">
            <span className="font-medium">{d.name}</span>
            <span className="text-muted-foreground">{d.dealer_type} · {d.timezone}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
