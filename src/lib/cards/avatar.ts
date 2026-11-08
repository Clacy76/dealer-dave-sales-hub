import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const AVATAR_MAX = 2 * 1024 * 1024;
/** Client-side check; the bucket also enforces 2 MB and image extensions. Pure, tested. */
export function avatarProblem(file: { type: string; size: number }) {
  if (!AVATAR_TYPES.includes(file.type)) return "Use a JPG, PNG or WebP image.";
  if (file.size > AVATAR_MAX) return "Photo must be 2 MB or smaller.";
  return null;
}
export function useAvatarUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["avatar-url", path], enabled: !!path, staleTime: 50 * 60 * 1000,
    queryFn: async () => (await supabase.storage.from("staff-photos").createSignedUrl(path!, 3600)).data?.signedUrl ?? null,
  });
}
