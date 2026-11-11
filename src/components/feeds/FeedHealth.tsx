import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { feedHealthOverview } from "@/lib/onboarding/setup.functions";
import { useAuth } from "@/lib/auth";
export function FeedHealth() {
  const { user } = useAuth(); const load = useServerFn(feedHealthOverview);
  const query = useQuery({ queryKey: ["platform-feed-health", user?.id], queryFn: () => load(), enabled: !!user });
  if (query.isPending) return <p role="status" className="py-5">Verifying feed health access…</p>;
  if (query.isError) return <p role="alert" className="py-5 text-sm text-muted-foreground">Feed health requires a verified platform administrator with two-step verification.</p>;
  return <section className="space-y-4 py-5"><h2 className="text-lg font-semibold">Inventory feed health · Read-only</h2><p className="text-sm text-muted-foreground">Automatic ingestion {query.data.ingestionEnabled ? "enabled" : "safety-locked"}. Latest {query.data.limit} configured sources; never proof of provider approval or file receipt.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-3">Dealer</th><th className="p-3">Feed</th><th className="p-3">Status</th><th className="p-3">Last success</th><th className="p-3">Failures</th></tr></thead><tbody>{query.data.sources.map(s => <tr key={s.id} className="border-t"><td className="p-3">{s.dealerships?.name ?? "Unknown dealership"}</td><td className="p-3">{s.name}</td><td className="p-3">{s.status}</td><td className="p-3">{s.last_success_at ? new Date(s.last_success_at).toLocaleString() : "Never"}</td><td className="p-3">{s.consecutive_failures}</td></tr>)}</tbody></table></div>{query.data.sources.length === 0 && <p className="text-sm text-muted-foreground">No feed sources configured.</p>}</section>;
}