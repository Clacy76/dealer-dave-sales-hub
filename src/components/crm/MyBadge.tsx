import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { UserRound, QrCode } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useAvatarUrl } from "@/lib/cards/avatar";

export function MyBadge({ dealershipId }: { dealershipId: string }) {
  const { user } = useAuth();
  const p = useQuery({ queryKey: ["my-profile", user!.id], queryFn: async () => (await supabase.from("profiles").select("full_name, email, title, phone, avatar_path").eq("id", user!.id).single()).data });
  const a = useAvatarUrl(p.data?.avatar_path);
  return (
    <Link to="/c/$dealershipId/profile" params={{ dealershipId }} className="flex items-center gap-3 rounded-full border bg-card py-1 pl-1 pr-4 shadow-card hover:bg-muted">
      {a.data ? <img src={a.data} alt="" width={40} height={40} className="size-10 rounded-full object-cover" /> : <span className="grid size-10 place-items-center rounded-full bg-muted"><UserRound className="size-5 text-muted-foreground" /></span>}
      <span className="text-sm leading-tight"><b className="block">{p.data?.full_name || p.data?.email}</b><span className="flex items-center gap-1 text-xs text-muted-foreground"><QrCode className="size-3" />{p.data?.title || "My card & profile"}</span></span>
    </Link>
  );
}
