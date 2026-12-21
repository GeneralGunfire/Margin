/** The old `landing_stats()` database function, as pure functions. */
import type { Profile, Progress, Subject } from "./types";

export type Curriculum = {
  subjects: Subject[];
  topics: { id: string; subject_id: number }[];
  lessons: { id: string; topic_id: string }[];
};

export type LandingStats = {
  tag: string;
  lessons_done: number;
  streak: number;
  subjects: { slug: string; name: string; color: string; done: number; total: number; pct: number }[];
};

const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg", year: "numeric", month: "2-digit", day: "2-digit" });
/** yyyy-mm-dd in Johannesburg. */
export const joburgDay = (d: Date) => fmt.format(d);
const previous = (key: string) => new Date(Date.parse(key + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10);

/** Consecutive Johannesburg days with a completed lesson, ending today or yesterday. */
export function joburgStreak(isoDates: string[], now = new Date()): number {
  const days = new Set(isoDates.map((s) => new Date(s)).filter((d) => !Number.isNaN(d.getTime())).map(joburgDay));
  let day = joburgDay(now);
  if (!days.has(day)) day = previous(day);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = previous(day);
  }
  return n;
}

export function landingStats(
  curriculum: Curriculum,
  people: { profile: Profile; progress: Progress[]; subjectIds: number[] }[],
  now = new Date(),
): LandingStats[] {
  const topicSubject = new Map(curriculum.topics.map((t) => [t.id, t.subject_id]));
  const lessonSubject = new Map(curriculum.lessons.map((l) => [l.id, topicSubject.get(l.topic_id)]));
  const subjects = [...curriculum.subjects].sort((a, b) => a.sort - b.sort);
  return people
    .map(({ profile, progress, subjectIds }) => {
      const done = progress.filter((p) => p.done);
      return {
        tag: profile.public_tag,
        lessons_done: done.length,
        streak: joburgStreak(done.map((p) => p.updated_at), now),
        subjects: subjects
          .filter((s) => subjectIds.includes(s.id))
          .map((s) => {
            const total = curriculum.lessons.filter((l) => lessonSubject.get(l.id) === s.id).length;
            const n = done.filter((p) => lessonSubject.get(p.lesson_id) === s.id).length;
            return { slug: s.slug, name: s.name, color: s.color, done: n, total, pct: total ? Math.round((100 * n) / total) : 0 };
          }),
      };
    })
    .sort((a, b) => a.tag.localeCompare(b.tag));
}
