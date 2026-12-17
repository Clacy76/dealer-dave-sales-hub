import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { DealershipRole } from "./modules";

export const myMembershipsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["memberships", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("memberships")
        .select("id, role, active, platform_granted, dealership_id, dealerships(id, name, dealer_type, onboarding_completed, deleted_at)")
        .eq("user_id", userId)
        .eq("active", true);
      if (error) throw error;
      // Deleted (soft-deleted) dealerships never appear in active lists, even for platform admins who can still read them.
      return (data ?? []).filter((m) => m.dealerships && !m.dealerships.deleted_at);
    },
  });

export const isPlatformAdminQuery = (userId: string) =>
  queryOptions({
    queryKey: ["platform-admin", userId],
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
      return (data ?? []).some((r) => r.role === "platform_admin");
    },
  });

export const dealershipQuery = (id: string) =>
  queryOptions({
    queryKey: ["dealership", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("dealerships").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const locationsQuery = (id: string) =>
  queryOptions({
    queryKey: ["locations", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("locations").select("*").eq("dealership_id", id).order("created_at");
      if (error) throw error;
      return data;
    },
  });

export const teamQuery = (id: string) =>
  queryOptions({
    queryKey: ["team", id],
    queryFn: async () => {
      const { data: members, error } = await supabase
        .from("memberships")
        .select("id, user_id, role, active, platform_granted, location_id, created_at")
        .eq("dealership_id", id)
        .is("removed_at", null)
        .order("created_at");
      if (error) throw error;
      // Platform Super Admins stay out of dealership lineups unless the viewer is a Super Admin too.
      const { data: auth } = await supabase.auth.getUser();
      const viewer = auth.user?.id;
      const { data: myRoles } = viewer
        ? await supabase.from("user_roles").select("role").eq("user_id", viewer)
        : { data: [] };
      const viewerIsSuper = (myRoles ?? []).some((r) => r.role === "platform_admin");
      let visible = members ?? [];
      if (!viewerIsSuper) {
        const { data: hidden, error: hErr } = await supabase.rpc("platform_staff_in_dealership", { _dealership_id: id });
        if (hErr) throw hErr;
        const hide = new Set((hidden ?? []) as unknown as string[]);
        visible = visible.filter((m) => !hide.has(m.user_id) || m.user_id === viewer);
      }
      const list = visible;
      const ids = [...new Set(list.map((m) => m.user_id))];
      const { data: profiles } = ids.length
        ? await supabase.from("profiles").select("id, full_name, email").in("id", ids)
        : { data: [] };
      const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
      return list.map((m) => ({ ...m, profile: byId.get(m.user_id) }));
    },
  });

export const invitationsQuery = (id: string) =>
  queryOptions({
    queryKey: ["invitations", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invitations")
        .select("id, email, role, token, accepted_at, expires_at, created_at, source")
        .eq("dealership_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const auditQuery = (id: string) =>
  queryOptions({
    queryKey: ["audit", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_events")
        .select("id, action, entity, details, created_at")
        .eq("dealership_id", id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
  });

export function rolesFor(memberships: { dealership_id: string; role: DealershipRole }[], dealershipId: string) {
  return memberships.filter((m) => m.dealership_id === dealershipId).map((m) => m.role);
}
