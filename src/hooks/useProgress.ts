import { useCallback, useEffect, useState } from "react";
import * as store from "@/lib/store";
import type { Progress } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { lessonById } from "@/lib/content";

/** The active profile's lesson progress, keyed by lesson id. */
export function useProgress() {
  const { profile } = useAuth();
  const uid = profile?.id;
  const [map, setMap] = useState<Record<string, Progress>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    const load = async () => {
      const rows = await store.listProgress(uid);
      setMap(Object.fromEntries(rows.map((p) => [p.lesson_id, p])));
      setLoading(false);
    };
    void load();
    return store.subscribe(() => void load());
  }, [uid]);

  const update = useCallback(
    async (lessonId: string, patch: Partial<Pick<Progress, "done" | "flagged" | "note">>) => {
      if (!uid || lessonById(lessonId)?.status === "stub") return; // stubs can't be marked
      setError(null);
      try {
        await store.upsertProgress(uid, lessonId, patch);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [uid],
  );

  return { progress: map, loading, error, update };
}
