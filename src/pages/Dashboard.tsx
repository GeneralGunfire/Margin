import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Flag } from "lucide-react";
import { supabase, type EventRow, type Paper } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { liveLessons as lessons } from "@/lib/content";
import { useProgress } from "@/hooks/useProgress";
import { greeting, startOfDay, streak, weeklyCounts } from "@/lib/stats";
import { Loading } from "@/components/ui/loading";
import { PageHead, Ring, SectionHead } from "@/components/page";
import { useWeeklyGoal } from "@/lib/prefs";

const today = new Date().toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long" });

export default function Dashboard() {
  const { profile, mySubjects, subjects } = useAuth();
  const { progress, loading: pLoading } = useProgress();
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [papers, setPapers] = useState<Paper[] | null>(null);
  const [goal] = useWeeklyGoal();

  useEffect(() => {
    const from = startOfDay();
    const to = new Date(from);
    to.setDate(to.getDate() + 60);
    supabase
      .from("events")
      .select("*")
      .gte("starts_at", from.toISOString())
      .lt("starts_at", to.toISOString())
      .order("starts_at")
      .then(({ data }) => setEvents((data as EventRow[]) ?? []));
    supabase
      .from("past_papers")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(3)
      .then(({ data }) => setPapers((data as Paper[]) ?? []));
  }, []);

  const subjectOf = (id: number | null) => subjects.find((s) => s.id === id);
  const bySlug = (slug: string) => subjects.find((s) => s.slug === slug);

  const d = useMemo(() => {
    const mine = new Set(mySubjects.map((s) => s.slug));
    const mineLessons = lessons.filter((l) => mine.has(l.subject));
    const done = mineLessons.filter((l) => progress[l.id]?.done);
    const doneDates = Object.values(progress).filter((p) => p.done).map((p) => p.updated_at);
    const rows = mySubjects.map((s) => {
      const ls = lessons.filter((l) => l.subject === s.slug);
      const n = ls.filter((l) => progress[l.id]?.done).length;
      return { ...s, done: n, total: ls.length, pct: ls.length ? Math.round((100 * n) / ls.length) : 0 };
    });
    const lastDone = [...done].sort((a, b) => progress[b.id].updated_at.localeCompare(progress[a.id].updated_at))[0];
    const undone = (slug?: string) => mineLessons.find((l) => !progress[l.id]?.done && (!slug || l.subject === slug));
    const weeks = weeklyCounts(doneDates, 1);
    return {
      total: mineLessons.length,
      done: done.length,
      pct: mineLessons.length ? Math.round((100 * done.length) / mineLessons.length) : 0,
      streak: streak(doneDates),
      thisWeek: weeks[weeks.length - 1].n,
      next: undone(lastDone?.subject) ?? undone(),
      flagged: Object.values(progress)
        .filter((p) => p.flagged)
        .map((p) => ({ p, l: mineLessons.find((l) => l.id === p.lesson_id) }))
        .filter((x) => x.l),
      rows,
    };
  }, [progress, mySubjects]);

  const nextExam = (events ?? []).find((e) => e.kind === "exam" || e.kind === "test");
  const examDays = nextExam ? Math.round((startOfDay(new Date(nextExam.starts_at)).getTime() - startOfDay().getTime()) / 86_400_000) : null;
  const firstName = profile?.display_name?.split(" ")[0];

  const Head = ({ children, to, link }: { children: string; to?: string; link?: string }) => <SectionHead title={children} to={to} link={link} />;
  const nextSubject = d.next ? bySlug(d.next.subject) : undefined;
  const big = (label: string, value: ReactNode, note?: string) => (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-4xl font-light tabular-nums tracking-tight text-foreground sm:text-5xl">{value}</p>
      {note && <p className="mt-1 truncate text-xs text-muted-foreground">{note}</p>}
    </div>
  );

  return (
    <div className="space-y-10">
      {/* Hero: greeting, then the numbers as plain large type */}
      <PageHead kicker={today} title={`${greeting()}${firstName ? `, ${firstName}` : ""}.`}>
        <Link to="/settings?tab=study" title="Change your weekly goal" className="flex items-center gap-3 rounded-full border border-border py-1.5 pl-1.5 pr-5 transition-colors hover:bg-secondary/50">
          <Ring value={d.thisWeek} max={goal} size={44} stroke={5}>
            <span className="text-[11px] font-semibold tabular-nums">{Math.min(d.thisWeek, goal)}</span>
          </Ring>
          <span className="text-xs">
            <span className="block font-medium text-foreground">Weekly goal</span>
            <span className="tabular-nums text-muted-foreground">{d.thisWeek}/{goal} lessons</span>
          </span>
        </Link>
      </PageHead>

      <div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">
          {big("Lessons done", <>{d.done}<span className="text-2xl text-muted-foreground">/{d.total}</span></>, `${d.pct}% of your subjects`)}
          {big("This week", d.thisWeek, d.thisWeek >= goal ? "Goal reached" : `${goal - d.thisWeek} to reach your goal`)}
          {big("Streak", <>{d.streak}<span className="ml-1 text-2xl text-muted-foreground">{d.streak === 1 ? "day" : "days"}</span></>, d.streak > 0 ? "Keep it going" : "Finish a lesson to start")}
          {big(nextExam ? `Next ${nextExam.kind}` : "Next exam", examDays === null ? "None" : examDays <= 0 ? "Today" : <>{examDays}<span className="ml-1 text-2xl text-muted-foreground">{examDays === 1 ? "day" : "days"}</span></>, nextExam?.title ?? "Add one in the calendar")}
        </div>
      </div>

      {/* Up next: a full-width banner in the subject's colour */}
      {pLoading ? (
        <Loading rows={2} />
      ) : d.next ? (
        <Link
          to={`/library/${d.next.id}`}
          className="group relative block overflow-hidden rounded-3xl p-7 sm:p-9"
          style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${nextSubject?.color ?? "var(--primary)"} 38%, var(--background)), color-mix(in srgb, ${nextSubject?.color ?? "var(--primary)"} 8%, var(--background)))` }}
        >
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-foreground/70">{d.done > 0 ? "Pick up where you left off" : "Start here"}</p>
          <p className="mt-3 max-w-2xl text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{d.next.title}</p>
          <p className="mt-2 text-sm text-foreground/70">{nextSubject?.name} · {d.next.topic}</p>
          <span className="mt-7 inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background">
            Continue <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </Link>
      ) : d.total === 0 ? (
        <p className="text-sm text-muted-foreground">No subjects selected. <Link to="/settings?tab=study" className="text-primary hover:underline">Choose subjects</Link></p>
      ) : null}

      {/* Subjects as a ranked progress list */}
      <section>
        <Head to="/library" link="Open library">Subjects</Head>
        {pLoading ? (
          <Loading rows={2} />
        ) : d.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No subjects selected. <Link to="/settings?tab=study" className="text-primary hover:underline">Open settings</Link></p>
        ) : (
          <ul>
            {[...d.rows].sort((a, b) => b.pct - a.pct).map((r) => (
              <li key={r.id}>
                <Link to={`/library/${r.slug}`} className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 border-b border-border py-4 first:border-t sm:grid-cols-[14rem_1fr_4rem]">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden="true" />
                    <span className="truncate text-[15px] font-medium text-foreground group-hover:text-primary">{r.name}</span>
                  </span>
                  <span className="order-3 col-span-2 h-2 overflow-hidden rounded-full bg-secondary sm:order-none sm:col-span-1" aria-hidden="true">
                    <span className="block h-full rounded-full" style={{ width: `${r.pct}%`, background: r.color }} />
                  </span>
                  <span className="text-right text-xs tabular-nums text-muted-foreground">{r.total ? `${r.done}/${r.total}` : "Soon"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {(d.flagged.length > 0 || (papers && papers.length > 0)) && (
        <div className="grid gap-12 lg:grid-cols-2">
          {d.flagged.length > 0 && (
            <section>
              <Head>Flagged</Head>
              <ul className="space-y-3">
                {d.flagged.map(({ p, l }) => (
                  <li key={p.lesson_id}>
                    <Link to={`/library/${l!.id}`} className="group flex items-start gap-3">
                      <Flag aria-hidden="true" className="mt-1 size-4 shrink-0 text-amber-500" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium group-hover:text-primary">{l!.title}</span>
                        {p.note && <span className="block text-xs text-muted-foreground">{p.note}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {papers && papers.length > 0 && (
            <section>
              <Head to="/papers" link="All papers">Recent papers</Head>
              <ul className="space-y-3">
                {papers.map((p) => (
                  <li key={p.id}>
                    <Link to="/papers" className="group flex items-baseline justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: subjectOf(p.subject_id)?.color }} aria-hidden="true" />
                        <span className="truncate text-sm font-medium group-hover:text-primary">{subjectOf(p.subject_id)?.name} {p.year}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">Paper {p.paper}{p.type === "memo" ? " · Memo" : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
