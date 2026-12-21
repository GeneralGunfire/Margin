import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as store from "./index";
import { exportData, importData, importLegacy, parseBackup, wipeAll } from "./backup";
import { keys, migrate, readRaw } from "./storage";
import { joburgStreak, landingStats } from "./stats";

class MemoryStorage {
  map = new Map<string, string>();
  full = false;
  get length() { return this.map.size; }
  key = (i: number) => [...this.map.keys()][i] ?? null;
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => {
    if (this.full) throw new DOMException("full", "QuotaExceededError");
    this.map.set(k, v);
  };
  removeItem = (k: string) => void this.map.delete(k);
}
let storage: MemoryStorage;
beforeEach(async () => {
  storage = new MemoryStorage();
  vi.stubGlobal("localStorage", storage);
  await wipeAll();
});

const make = (name = "Ann") => store.createProfile({ display_name: name });
const event: store.EventInput = { title: "Maths", kind: "exam", subject_id: 2, starts_at: "2027-03-01T07:00:00.000Z", ends_at: null, all_day: false, notes: null };
const paperInput: store.PaperInput = { title: "p.pdf", subject_id: 2, year: 2025, paper: 1, term: null, type: "paper" };
const pdf = () => new Blob(["%PDF-1.4 test"], { type: "application/pdf" });

describe("profiles and records", () => {
  it("creates up to two profiles that follow every subject", async () => {
    const a = await make();
    expect(a.public_tag).toBe("AN");
    expect(await store.listUserSubjects(a.id)).toHaveLength(10);
    await make("Ben");
    await expect(make("Cal")).rejects.toThrow("limited to two users");
  });

  it("switches and clears the active profile", async () => {
    const a = await make();
    await store.setActiveProfile(a.id);
    expect(store.activeProfileId()).toBe(a.id);
    await store.setActiveProfile(null);
    expect(store.activeProfileId()).toBeNull();
  });

  it("follows and unfollows subjects", async () => {
    const a = await make();
    await store.setUserSubject(a.id, 3, false);
    expect(await store.listUserSubjects(a.id)).not.toContain(3);
    await store.setUserSubject(a.id, 3, true);
    expect(await store.listUserSubjects(a.id)).toContain(3);
  });

  it("upserts progress and keeps profiles apart", async () => {
    const a = await make();
    const b = await make("Ben");
    await store.upsertProgress(a.id, "x", { done: true });
    await store.upsertProgress(a.id, "x", { note: "hard", flagged: true });
    expect(await store.listProgress(a.id)).toMatchObject([{ done: true, flagged: true, note: "hard" }]);
    expect(await store.listProgress(b.id)).toEqual([]);
  });

  it("creates, edits and deletes events, including all-day", async () => {
    const a = await make();
    await store.saveEvent(a.id, event);
    await store.saveEvent(a.id, { ...event, kind: "study", all_day: true, starts_at: "2027-02-01T00:00:00+02:00" });
    const [first, second] = await store.listEvents(a.id);
    expect(first.all_day).toBe(true);
    await store.saveEvent(a.id, { ...event, title: "New" }, second.id);
    await store.deleteEvent(a.id, first.id);
    expect(await store.listEvents(a.id)).toMatchObject([{ title: "New" }]);
  });

  it("stores papers and lets only the uploader delete", async () => {
    const a = await make();
    const b = await make("Ben");
    const row = await store.addPaper(a.id, paperInput, pdf());
    expect(await (await store.paperFile(row)).text()).toContain("%PDF");
    await expect(store.deletePaper(b.id, row.id)).rejects.toThrow("uploaded");
    await store.deletePaper(a.id, row.id);
    expect(await store.listPapers()).toEqual([]);
    await expect(store.paperFile(row)).rejects.toThrow("no longer");
  });
});

describe("failures and migration", () => {
  it("reports a full store and keeps the old data", async () => {
    const a = await make();
    const seen: string[] = [];
    const off = store.onStorageError((m) => seen.push(m));
    storage.full = true;
    await expect(store.upsertProgress(a.id, "x", { done: true })).rejects.toThrow("full or blocked");
    storage.full = false;
    off();
    expect(seen.length).toBeGreaterThan(0);
    expect(await store.listProgress(a.id)).toEqual([]);
  });

  it("falls back on damaged JSON and keeps a copy", async () => {
    storage.map.set(keys.profiles, "{nope");
    expect(await store.listProfiles()).toEqual([]);
    expect(storage.map.get(keys.profiles + ":damaged")).toBe("{nope");
  });

  it("works when storage throws on access", async () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); } });
    expect(store.storageAvailable()).toBe(false);
    const a = await make();
    expect(await store.listProfiles()).toHaveLength(1);
    await wipeAll();
    expect(a.id).toBeTruthy();
  });

  it("runs migrations once, in order", () => {
    storage.map.set(keys.schema, "1");
    const ran: number[] = [];
    expect(migrate({ 1: () => ran.push(1), 2: () => ran.push(2) }, 3)).toBe(3);
    migrate({ 1: () => ran.push(1) }, 3);
    expect(ran).toEqual([1, 2]);
    expect(readRaw(keys.schema)).toBe("3");
  });
});

describe("streak (Africa/Johannesburg)", () => {
  const now = new Date("2027-03-10T10:00:00+02:00");
  const day = (d: string, t = "12:00") => `2027-03-${d}T${t}:00+02:00`;
  it("counts back from today or yesterday", () => {
    expect(joburgStreak([day("10"), day("09"), day("08")], now)).toBe(3);
    expect(joburgStreak([day("09"), day("08")], now)).toBe(2);
    expect(joburgStreak([day("08"), day("07")], now)).toBe(0);
    expect(joburgStreak([], now)).toBe(0);
  });
  it("stops at a gap and counts a day once", () => {
    expect(joburgStreak([day("10"), day("10", "08:00"), day("08")], now)).toBe(1);
  });
  it("splits days at Johannesburg midnight, not UTC", () => {
    expect(joburgStreak(["2027-03-09T22:30:00Z", "2027-03-09T21:30:00Z"], now)).toBe(2);
    const justAfter = new Date("2027-03-10T00:01:00+02:00");
    expect(joburgStreak([day("09", "23:59")], justAfter)).toBe(1);
    expect(joburgStreak([day("08", "23:59")], justAfter)).toBe(0);
  });
  it("crosses a month boundary", () => {
    expect(joburgStreak([day("01"), "2027-02-28T12:00:00+02:00"], new Date(day("01", "13:00")))).toBe(2);
  });
});

describe("landing stats", () => {
  it("totals per followed subject, in subject order", () => {
    const curriculum = {
      subjects: [{ id: 2, slug: "b", name: "B", color: "#000", sort: 2 }, { id: 1, slug: "a", name: "A", color: "#111", sort: 1 }],
      topics: [{ id: "a/t", subject_id: 1 }],
      lessons: [{ id: "a/t/1", topic_id: "a/t" }, { id: "a/t/2", topic_id: "a/t" }, { id: "a/t/3", topic_id: "a/t" }],
    };
    const row = { user_id: "p", lesson_id: "a/t/1", done: true, flagged: false, note: null, updated_at: "2027-03-10T08:00:00Z" };
    const [s] = landingStats(curriculum, [{ profile: { id: "p", display_name: "P", public_tag: "PP", avatar_url: null }, progress: [row], subjectIds: [1, 2] }], new Date("2027-03-10T09:00:00Z"));
    expect(s).toMatchObject({ tag: "PP", lessons_done: 1, streak: 1 });
    expect(s.subjects.map((x) => [x.slug, x.done, x.total, x.pct])).toEqual([["a", 1, 3, 33], ["b", 0, 0, 0]]);
  });
});

describe("backup", () => {
  it("round-trips everything, including PDFs", async () => {
    const a = await make();
    await store.upsertProgress(a.id, "x", { done: true });
    await store.saveEvent(a.id, event);
    const paper = await store.addPaper(a.id, paperInput, pdf());
    const text = JSON.stringify(await exportData());
    await wipeAll();
    await importData(text);
    expect(await store.listProfiles()).toMatchObject([{ id: a.id }]);
    expect(await store.listProgress(a.id)).toHaveLength(1);
    expect(await store.listEvents(a.id)).toHaveLength(1);
    expect(await (await store.paperFile(paper)).text()).toContain("%PDF");
  });

  it("rejects bad files without touching data", async () => {
    await make();
    for (const bad of ["nope", "{}", JSON.stringify({ app: "margin", version: 1, profiles: [{}] })]) {
      expect(() => parseBackup(bad)).toThrow("usable");
      await expect(importData(bad)).rejects.toThrow();
    }
    expect(await store.listProfiles()).toHaveLength(1);
  });

  it("puts the old data back when a restore runs out of space", async () => {
    const a = await make();
    const text = JSON.stringify(await exportData());
    await store.upsertProgress(a.id, "keep", { done: true });
    const realSet = storage.setItem;
    let failed = false;
    storage.setItem = (k, v) => {
      if (!failed && k === keys.profiles) {
        failed = true;
        throw new DOMException("full", "QuotaExceededError");
      }
      realSet(k, v);
    };
    await expect(importData(text)).rejects.toThrow("full or blocked");
    expect(await store.listProgress(a.id)).toHaveLength(1);
  });
});

describe("old data import", () => {
  const old = JSON.stringify({
    profiles: [{ id: "u1", display_name: "Ann", public_tag: "AN", avatar_url: "u1/a.jpg" }, { id: "u2", display_name: "Ben", public_tag: "BE", avatar_url: null }],
    user_subjects: [{ user_id: "u1", subject_id: 2 }, { user_id: "u1", subject_id: 3 }],
    lesson_progress: [{ user_id: "u1", lesson_id: "x", done: true, flagged: false, note: null, updated_at: "2026-01-01T10:00:00+00:00" }],
    events: [],
    past_papers: [],
  });

  it("is idempotent and never overwrites newer progress", async () => {
    expect(await importLegacy(old)).toEqual({ profiles: 2, lessons: 1 });
    const [a] = await store.listProfiles();
    expect(await store.listUserSubjects(a.id)).toEqual([2, 3]);
    await store.upsertProgress(a.id, "x", { done: false });
    await store.setUserSubject(a.id, 4, true);
    expect(await importLegacy(old)).toEqual({ profiles: 2, lessons: 0 });
    expect(await store.listProfiles()).toHaveLength(2);
    expect(await store.listProgress(a.id)).toMatchObject([{ done: false }]);
    expect(await store.listUserSubjects(a.id)).toContain(4);
  });

  it("refuses when there is no free slot, writing nothing", async () => {
    await make("Zed");
    await expect(importLegacy(old)).rejects.toThrow("no free profile slot");
    expect(await store.listProfiles()).toHaveLength(1);
  });
});
