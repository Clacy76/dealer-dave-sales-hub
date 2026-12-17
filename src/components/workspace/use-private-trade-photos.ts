import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Each new download checks current storage permissions. Blob URLs are local, not storage credentials. */
export function usePrivateTradePhotos(paths: string[]): { urls: Record<string, string>; failed: boolean } {
  const [result, setResult] = useState<{ paths: string[]; urls: Record<string, string>; failed: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const allocated: string[] = [];
    void (async () => {
      const urls: Record<string, string> = {};
      let failed = false;
      // Avoid downloading an entire photo packet concurrently.
      for (const path of paths) {
        if (cancelled) return;
        try {
          const { data, error } = await supabase.storage.from("trade-in-photos").download(path);
          if (cancelled) return;
          if (error || !data) { failed = true; continue; }
          const url = URL.createObjectURL(data);
          allocated.push(url);
          urls[path] = url;
        } catch { failed = true; }
      }
      if (!cancelled) setResult({ paths, urls, failed });
    })();
    return () => {
      cancelled = true;
      allocated.forEach(url => URL.revokeObjectURL(url));
    };
  }, [paths]);
  return result?.paths === paths ? result : { urls: {}, failed: false };
}