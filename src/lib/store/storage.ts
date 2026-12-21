/**
 * Safe, versioned access to localStorage. Every read and write is guarded: storage can be
 * blocked, full, empty or hold damaged JSON, and none of that may crash the app.
 */
export const PREFIX = "margin:v1:";
export const SCHEMA_VERSION = 1;

export const keys = {
  schema: PREFIX + "schemaVersion",
  profiles: PREFIX + "profiles",
  active: PREFIX + "activeProfile",
  papers: PREFIX + "papersMeta", // shared: both profiles see all papers
  progress: (pid: string) => `${PREFIX}${pid}:progress`,
  events: (pid: string) => `${PREFIX}${pid}:events`,
  userSubjects: (pid: string) => `${PREFIX}${pid}:userSubjects`,
};

export class StorageError extends Error {}

const listeners = new Set<() => void>();
const errorListeners = new Set<(message: string) => void>();
const memory = new Map<string, string>(); // used only when localStorage is unavailable
let lastError: string | null = null;

function backend(): Storage | null {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    s.getItem(keys.schema);
    return s;
  } catch {
    return null;
  }
}

export const storageAvailable = () => backend() !== null;

export function reportError(message: string) {
  lastError = message;
  errorListeners.forEach((f) => f(message));
}

export function onStorageError(f: (message: string) => void) {
  errorListeners.add(f);
  if (lastError) f(lastError);
  return () => void errorListeners.delete(f);
}

export const clearStorageError = () => void (lastError = null);

/** Called after any change, from this tab or another one. */
export function subscribe(f: () => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}
export const notify = () => listeners.forEach((f) => f());

globalThis.addEventListener?.("storage", (e) => {
  const key = (e as StorageEvent).key;
  if (key === null || key.startsWith(PREFIX)) notify();
});

export function readRaw(key: string): string | null {
  const s = backend();
  try {
    return s ? s.getItem(key) : (memory.get(key) ?? null);
  } catch {
    return null;
  }
}

/** Parsed and validated value, or the fallback. Damaged data is copied aside, not silently lost. */
export function read<T>(key: string, valid: (v: unknown) => v is T, fallback: T): T {
  const raw = readRaw(key);
  if (raw === null) return fallback;
  try {
    const v: unknown = JSON.parse(raw);
    if (valid(v)) return v;
  } catch {
    /* handled below */
  }
  try {
    backend()?.setItem(key + ":damaged", raw);
  } catch {
    /* nothing more we can do */
  }
  reportError("Some saved data was damaged and could not be read. Import a backup from Settings to restore it.");
  return fallback;
}

export function writeRaw(key: string, value: string | null) {
  const s = backend();
  try {
    if (!s) {
      if (value === null) memory.delete(key);
      else memory.set(key, value);
    } else if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    const message = "This browser's storage is full or blocked, so that change was not saved. Export your data, then free up some space.";
    reportError(message);
    throw new StorageError(message);
  }
}

export function write(key: string, value: unknown) {
  writeRaw(key, JSON.stringify(value));
  notify();
}

export function remove(key: string) {
  writeRaw(key, null);
  notify();
}

/** Every key this app owns. */
export function ownKeys(): string[] {
  const s = backend();
  if (!s) return [...memory.keys()].filter((k) => k.startsWith(PREFIX));
  const out: string[] = [];
  try {
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(PREFIX)) out.push(k);
    }
  } catch {
    /* blocked */
  }
  return out;
}

/** Steps that upgrade stored data: migrations[n] takes version n to n + 1. */
export type Migrations = Record<number, () => void>;

export function migrate(migrations: Migrations = {}, target = SCHEMA_VERSION): number {
  const stored = Number(readRaw(keys.schema) ?? 0);
  let v = Number.isInteger(stored) && stored > 0 ? stored : 0;
  if (v > target) {
    reportError("This data was saved by a newer version of Margin. Reload to update before making changes.");
    return v;
  }
  try {
    while (v < target) {
      migrations[v]?.();
      v++;
      writeRaw(keys.schema, String(v));
    }
  } catch {
    reportError("Saved data could not be upgraded. Export it before making changes.");
  }
  return v;
}
