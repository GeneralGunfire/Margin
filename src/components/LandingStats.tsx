import { useEffect, useState } from "react";
import * as store from "@/lib/store";
import type { LandingStats as Stats } from "@/lib/store/stats";

/** Lessons done, streak and subject progress for each profile in this browser. */
export default function LandingStats() {
  const [stats, setStats] = useState<Stats[]>([]);
  useEffect(() => {
    const load = async () => setStats(await store.getLandingStats());
    void load();
    return store.subscribe(() => void load());
  }, []);
  if (!stats.length) return null;
  return (
    <section aria-label="Progress" className="grid gap-4 sm:grid-cols-2">
      {stats.map((s, i) => (
        <div key={i} className="rounded-2xl border border-border p-4">
          <p className="text-sm font-semibold">{s.tag}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {s.lessons_done} {s.lessons_done === 1 ? "lesson" : "lessons"} done · {s.streak} day streak
          </p>
          <ul className="mt-3 space-y-2">
            {s.subjects.map((sub) => (
              <li key={sub.slug}>
                <span className="flex justify-between gap-2 text-[11px]">
                  <span className="truncate">{sub.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{sub.done}/{sub.total} · {sub.pct}%</span>
                </span>
                <span className="mt-1 block h-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <span className="block h-full rounded-full" style={{ width: `${sub.pct}%`, background: sub.color }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
