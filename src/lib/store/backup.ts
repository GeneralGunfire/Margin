/** Export and restore everything, and the one-time import of the old database export. */
import { clearBlobs, deleteBlob, getBlob, putBlob } from "./blobs";
import { createProfile, listProfiles, MAX_PROFILES, replaceProgress, listProgress, setUserSubjects, subjects, tagFor, updateProfile } from "./index";
import { keys, notify, ownKeys, read, readRaw, SCHEMA_VERSION, writeRaw } from "./storage";
import type { EventRow, Paper, Profile, Progress } from "./types";
import { isEvent, isIdList, isObj, isPaper, isProfile, isProgress, listOf } from "./validate";

export type Backup = {
  app: "margin";
  version: number;
  exported_at: string;
  profiles: Profile[];
  data: Record<string, { progress: Progress[]; events: EventRow[]; userSubjects: number[] }>;
  papers: Paper[];
  files: Record<string, { type: string; base64: string }>;
};

const toBase64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function exportData(): Promise<Backup> {
  const profiles = await listProfiles();
  const papers = read(keys.papers, listOf(isPaper), []);
  const data: Backup["data"] = {};
  for (const p of profiles) {
    data[p.id] = {
      progress: read(keys.progress(p.id), listOf(isProgress), []),
      events: read(keys.events(p.id), listOf(isEvent), []),
      userSubjects: read(keys.userSubjects(p.id), isIdList, subjects.map((s) => s.id)),
    };
  }
  const files: Backup["files"] = {};
  for (const paper of papers) {
    const blob = await getBlob(paper.file_path);
    if (blob) files[paper.file_path] = { type: blob.type, base64: toBase64(new Uint8Array(await blob.arrayBuffer())) };
  }
  return { app: "margin", version: SCHEMA_VERSION, exported_at: new Date().toISOString(), profiles, data, papers, files };
}

const bad = (why: string): never => {
  throw new Error(`That isn't a usable Margin backup: ${why}.`);
};

export function parseBackup(text: string): Backup {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return bad("it is not valid JSON");
  }
  if (!isObj(v) || v.app !== "margin") return bad("it was not exported by Margin");
  if (v.version !== SCHEMA_VERSION) return bad("it comes from a different version");
  if (!listOf(isProfile)(v.profiles) || v.profiles.length > MAX_PROFILES) return bad("the profiles are wrong");
  if (!listOf(isPaper)(v.papers)) return bad("the paper list is wrong");
  if (!isObj(v.data) || !isObj(v.files)) return bad("parts are missing");
  for (const p of v.profiles) {
    const d = v.data[p.id];
    if (!isObj(d) || !listOf(isProgress)(d.progress) || !listOf(isEvent)(d.events) || !isIdList(d.userSubjects))
      return bad(`the data for ${p.display_name} is wrong`);
  }
  for (const f of Object.values(v.files)) {
    if (!isObj(f) || typeof f.type !== "string" || typeof f.base64 !== "string") return bad("a file is damaged");
    try {
      atob(f.base64);
    } catch {
      return bad("a file is damaged");
    }
  }
  return v as unknown as Backup;
}

/** Replaces all data with the backup. If saving fails part way, the previous data is put back. */
export async function importData(text: string) {
  const b = parseBackup(text); // validate everything before touching anything
  const before = new Map(ownKeys().map((k) => [k, readRaw(k)]));
  const oldFiles = read(keys.papers, listOf(isPaper), []).map((p) => p.file_path);

  for (const [path, f] of Object.entries(b.files)) await putBlob(path, new Blob([fromBase64(f.base64)], { type: f.type }));

  try {
    for (const k of before.keys()) writeRaw(k, null);
    writeRaw(keys.schema, String(SCHEMA_VERSION));
    for (const p of b.profiles) {
      writeRaw(keys.progress(p.id), JSON.stringify(b.data[p.id].progress));
      writeRaw(keys.events(p.id), JSON.stringify(b.data[p.id].events));
      writeRaw(keys.userSubjects(p.id), JSON.stringify(b.data[p.id].userSubjects));
    }
    writeRaw(keys.papers, JSON.stringify(b.papers));
    writeRaw(keys.profiles, JSON.stringify(b.profiles));
    const active = before.get(keys.active);
    if (active && b.profiles.some((p) => JSON.stringify(p.id) === active)) writeRaw(keys.active, active);
  } catch (e) {
    for (const k of ownKeys()) writeRaw(k, null);
    for (const [k, v] of before) writeRaw(k, v);
    notify();
    throw e;
  }
  for (const path of oldFiles) if (!b.files[path]) await deleteBlob(path).catch(() => {});
  notify();
}

/** Removes every profile, record and file. */
export async function wipeAll() {
  for (const k of ownKeys()) writeRaw(k, null);
  await clearBlobs().catch(() => {});
  notify();
}

/**
 * Imports the old database export (margin-backup.json). Safe to run again: each old profile is
 * remembered by its old id, and newer local progress is never overwritten.
 */
export async function importLegacy(text: string): Promise<{ profiles: number; lessons: number }> {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  if (isObj(root) && !root.profiles) root = root.data ?? root.tables;
  if (!isObj(root) || !Array.isArray(root.profiles)) throw new Error("No profiles found. Choose margin-backup.json.");
  const rows = (name: string) => {
    const t = (root as Record<string, unknown>)[name];
    return (Array.isArray(t) ? t : []).filter(isObj);
  };

  const old = rows("profiles").filter((p) => typeof p.id === "string");
  if (!old.length || old.length > MAX_PROFILES) throw new Error("The file should hold one or two profiles.");

  // Old subject ids are mapped by slug when the export includes the subjects table.
  const slugOf = new Map(rows("subjects").map((s) => [s.id, s.slug]));
  const subjectId = (id: unknown) => (slugOf.has(id) ? subjects.find((s) => s.slug === slugOf.get(id))?.id : subjects.find((s) => s.id === id)?.id);

  // Decide who goes where before writing anything.
  const local = await listProfiles();
  const nameOf = (p: Record<string, unknown>) => String(p.display_name || p.public_tag || "Student");
  const tagOf = (p: Record<string, unknown>) => String(p.public_tag || tagFor(nameOf(p))).toUpperCase();
  const claimed = new Set<string>();
  const plan = old.map((p) => {
    const match =
      local.find((l) => l.legacy_id === p.id) ??
      local.find((l) => !l.legacy_id && !claimed.has(l.id) && l.public_tag.toUpperCase() === tagOf(p));
    if (match) claimed.add(match.id);
    return { p, match };
  });
  const needed = plan.filter((x) => !x.match).length;
  if (local.length + needed > MAX_PROFILES)
    throw new Error(`There is no free profile slot. Set a profile's public tag to ${plan.filter((x) => !x.match).map((x) => tagOf(x.p)).join(" or ")} in Settings, then import again.`);

  let lessons = 0;
  for (const { p, match } of plan) {
    const legacyId = p.id as string;
    const firstTime = match?.legacy_id !== legacyId;
    const target = match ?? (await createProfile({ display_name: nameOf(p), public_tag: tagOf(p), legacy_id: legacyId }));
    if (firstTime) {
      await updateProfile(target.id, { legacy_id: legacyId });
      const followed = rows("user_subjects").filter((r) => r.user_id === legacyId).map((r) => subjectId(r.subject_id));
      const ids = followed.filter((id): id is number => id !== undefined);
      if (ids.length) await setUserSubjects(target.id, ids);
    }
    const merged = new Map((await listProgress(target.id)).map((r) => [r.lesson_id, r]));
    for (const r of rows("lesson_progress").filter((r) => r.user_id === legacyId)) {
      const row = { user_id: target.id, lesson_id: r.lesson_id, done: !!r.done, flagged: !!r.flagged, note: r.note ?? null, updated_at: r.updated_at };
      if (!isProgress(row)) continue;
      const mine = merged.get(row.lesson_id);
      if (!mine || Date.parse(row.updated_at) > Date.parse(mine.updated_at)) {
        merged.set(row.lesson_id, row);
        lessons++;
      }
    }
    await replaceProgress(target.id, [...merged.values()]);
  }
  return { profiles: plan.length, lessons };
}
