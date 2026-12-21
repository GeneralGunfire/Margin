/** The one place the app reads and writes its data. Async, like the server API it replaced. */
import curriculum from "@/data/curriculum.json";
import { deleteBlob, getBlob, putBlob } from "./blobs";
import { keys, migrate, read, remove, write } from "./storage";
import { landingStats } from "./stats";
import type { EventRow, Paper, Profile, Progress, Subject } from "./types";
import { isEvent, isIdList, isPaper, isProfile, isProgress, isString, listOf } from "./validate";

export * from "./types";
export { subscribe, onStorageError, clearStorageError, storageAvailable } from "./storage";

export const MAX_PROFILES = 2;
export const subjects: Subject[] = [...curriculum.subjects].sort((a, b) => a.sort - b.sort);

migrate();

const newId = () => globalThis.crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const tagFor = (name: string) => name.trim().slice(0, 2).toUpperCase();

// ---- profiles ----
const profilesNow = () => read(keys.profiles, listOf(isProfile), []);
export const listProfiles = async () => profilesNow();
export const activeProfileId = () => {
  const id = read(keys.active, isString, "");
  return profilesNow().some((p) => p.id === id) ? id : null;
};
export async function setActiveProfile(id: string | null) {
  if (id === null) remove(keys.active);
  else write(keys.active, id);
}

export async function createProfile(input: { display_name: string; avatar_url?: string | null; public_tag?: string; legacy_id?: string }): Promise<Profile> {
  const all = profilesNow();
  if (all.length >= MAX_PROFILES) throw new Error("Margin is limited to two users");
  const name = input.display_name.trim();
  if (!name) throw new Error("Enter a name.");
  const profile: Profile = {
    id: newId(),
    display_name: name,
    public_tag: (input.public_tag || tagFor(name)).toUpperCase().slice(0, 4),
    avatar_url: input.avatar_url ?? null,
    ...(input.legacy_id ? { legacy_id: input.legacy_id } : {}),
  };
  // Subjects first: if the profile write then fails, nothing visible is left half made.
  write(keys.userSubjects(profile.id), subjects.map((s) => s.id));
  write(keys.profiles, [...all, profile]);
  return profile;
}

export async function updateProfile(id: string, patch: Partial<Pick<Profile, "display_name" | "public_tag" | "avatar_url" | "legacy_id">>) {
  write(keys.profiles, profilesNow().map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

// ---- followed subjects ----
const subjectIdsNow = (pid: string) => read(keys.userSubjects(pid), isIdList, subjects.map((s) => s.id));
export const listUserSubjects = async (pid: string) => subjectIdsNow(pid);
export async function setUserSubjects(pid: string, ids: number[]) {
  write(keys.userSubjects(pid), [...new Set(ids)]);
}
export async function setUserSubject(pid: string, subjectId: number, followed: boolean) {
  const others = subjectIdsNow(pid).filter((id) => id !== subjectId);
  write(keys.userSubjects(pid), followed ? [...others, subjectId] : others);
}

// ---- lesson progress ----
const progressNow = (pid: string) => read(keys.progress(pid), listOf(isProgress), []);
export const listProgress = async (pid: string) => progressNow(pid);
export async function upsertProgress(pid: string, lessonId: string, patch: Partial<Pick<Progress, "done" | "flagged" | "note">>, at = new Date()): Promise<Progress> {
  const all = progressNow(pid);
  const prev = all.find((p) => p.lesson_id === lessonId);
  const next: Progress = {
    ...(prev ?? { user_id: pid, lesson_id: lessonId, done: false, flagged: false, note: null }),
    ...patch,
    updated_at: at.toISOString(), // drives the streak
  };
  write(keys.progress(pid), [...all.filter((p) => p.lesson_id !== lessonId), next]);
  return next;
}
export async function replaceProgress(pid: string, rows: Progress[]) {
  write(keys.progress(pid), rows);
}

// ---- events ----
const eventsNow = (pid: string) => read(keys.events(pid), listOf(isEvent), []);
export const listEvents = async (pid: string) => eventsNow(pid).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
export type EventInput = Omit<EventRow, "id" | "user_id" | "created_at">;
export async function saveEvent(pid: string, input: EventInput, id?: string) {
  const all = eventsNow(pid);
  if (id) write(keys.events(pid), all.map((e) => (e.id === id ? { ...e, ...input } : e)));
  else write(keys.events(pid), [...all, { ...input, id: newId(), user_id: pid, created_at: new Date().toISOString() }]);
}
export async function deleteEvent(pid: string, id: string) {
  write(keys.events(pid), eventsNow(pid).filter((e) => e.id !== id));
}

// ---- past papers ----
const papersNow = () => read(keys.papers, listOf(isPaper), []);
export const listPapers = async () => papersNow().sort((a, b) => b.created_at.localeCompare(a.created_at));
export type PaperInput = Pick<Paper, "title" | "subject_id" | "year" | "paper" | "term" | "type">;
export async function addPaper(pid: string, input: PaperInput, file: Blob): Promise<Paper> {
  const id = newId();
  const row: Paper = { ...input, id, file_path: `${pid}/${id}.pdf`, uploaded_by: pid, created_at: new Date().toISOString() };
  await putBlob(row.file_path, file);
  try {
    write(keys.papers, [...papersNow(), row]);
  } catch (e) {
    await deleteBlob(row.file_path).catch(() => {});
    throw e;
  }
  return row;
}
export async function deletePaper(pid: string, id: string) {
  const row = papersNow().find((p) => p.id === id);
  if (!row) return;
  if (row.uploaded_by !== pid) throw new Error("Only the person who uploaded a paper can delete it.");
  write(keys.papers, papersNow().filter((p) => p.id !== id));
  await deleteBlob(row.file_path);
}
export async function paperFile(paper: Paper): Promise<Blob> {
  const blob = await getBlob(paper.file_path);
  if (!blob) throw new Error("The PDF for this paper is no longer in this browser. Import a backup to restore it.");
  return blob;
}

// ---- landing stats ----
export const getLandingStats = async () =>
  landingStats(
    curriculum,
    profilesNow().map((profile) => ({ profile, progress: progressNow(profile.id), subjectIds: subjectIdsNow(profile.id) })),
  );
