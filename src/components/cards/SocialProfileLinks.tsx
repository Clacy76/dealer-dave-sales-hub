import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { patchAccountPrefs } from "@/lib/dashboard-settings";
import { normalizeSocialLink, savedSocialLinks, SOCIAL_LABELS, SOCIAL_PLATFORMS, type SocialLinks } from "@/lib/cards/social-links";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SocialProfileLinks({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["my-social-links", userId], queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("ui_prefs").eq("id", userId).single();
    if (error) throw error;
    return savedSocialLinks(data.ui_prefs);
  } });
  const [links, setLinks] = useState<SocialLinks>({ facebook: "", instagram: "", linkedin: "" });
  useEffect(() => { if (query.data) setLinks(query.data); }, [query.data]);
  const save = useMutation({ mutationFn: async () => {
    const normalized = Object.fromEntries(SOCIAL_PLATFORMS.map(p => [p, normalizeSocialLink(p, links[p])])) as SocialLinks;
    await patchAccountPrefs(userId, prefs => ({ ...prefs, socialLinks: normalized }));
    return normalized;
  }, onSuccess: data => { setLinks(data); qc.setQueryData(["my-social-links", userId], data); } });
  return <section className="mt-6 rounded-xl border bg-card p-5" aria-labelledby="social-profile-heading">
    <h2 id="social-profile-heading" className="mb-2 font-semibold">Social Accounts & Profile Links</h2>
    <p className="mb-4 text-sm text-muted-foreground">Save your own public profile links. These are saved privately to your DealerIQ profile, not added to your public business card. A link does not give D.A.I.V.E. permission to post.</p>
    {query.isPending ? <p role="status">Loading social links…</p> : query.isError ? <div role="alert">Unable to load social links. <Button variant="outline" onClick={() => void query.refetch()}>Retry social links</Button></div> :
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
        {SOCIAL_PLATFORMS.map(platform => <div key={platform}>
          <Label htmlFor={`social-${platform}`}>{SOCIAL_LABELS[platform]} profile link</Label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Input id={`social-${platform}`} type="url" placeholder={`https://www.${platform}.com/your-profile`} maxLength={500} value={links[platform]} disabled={save.isPending} onChange={e => { setLinks(prev => ({ ...prev, [platform]: e.target.value })); save.reset(); }} className="min-w-0 flex-1" />
            {query.data?.[platform] && <Button asChild variant="outline" size="sm"><a href={query.data[platform]} target="_blank" rel="noreferrer">Open {SOCIAL_LABELS[platform]} profile</a></Button>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{query.data?.[platform] ? "Link saved · " : ""}Not connected for posting</p>
        </div>)}
        <p className="rounded-md bg-muted p-3 text-sm">Automatic posting is not active. LinkedIn needs an approved application connection and your consent. Facebook and Instagram need a separate approved publishing setup. Until then, review and publish posts manually on your social accounts.</p>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving social links…" : "Save social links"}</Button>
        {save.isSuccess && <p role="status" className="text-sm">Social profile links saved. Posting is not connected.</p>}
        {save.isError && <p role="alert" className="text-sm text-destructive">{save.error instanceof Error ? save.error.message : "Unable to save social links."}</p>}
      </form>}
  </section>;
}