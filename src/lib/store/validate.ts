import type { EventRow, Paper, Profile, Progress } from "./types";

export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string";
const strOrNull = (v: unknown) => v === null || typeof v === "string";
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const bool = (v: unknown) => typeof v === "boolean";
const date = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));

export const isProfile = (v: unknown): v is Profile =>
  isObj(v) && str(v.id) && str(v.display_name) && str(v.public_tag) && strOrNull(v.avatar_url);
export const isProgress = (v: unknown): v is Progress =>
  isObj(v) && str(v.user_id) && str(v.lesson_id) && bool(v.done) && bool(v.flagged) && strOrNull(v.note) && str(v.updated_at);
export const isEvent = (v: unknown): v is EventRow =>
  isObj(v) && str(v.id) && str(v.user_id) && str(v.title) && ["exam", "test", "study", "deadline"].includes(v.kind as string) &&
  date(v.starts_at) && (v.ends_at === null || date(v.ends_at)) && bool(v.all_day) && strOrNull(v.notes) &&
  (v.subject_id === null || num(v.subject_id));
export const isPaper = (v: unknown): v is Paper =>
  isObj(v) && str(v.id) && str(v.file_path) && strOrNull(v.title) && num(v.subject_id) && num(v.year) && num(v.paper) &&
  (v.term === null || num(v.term)) && (v.type === "paper" || v.type === "memo") && str(v.uploaded_by) && str(v.created_at);

export const listOf = <T>(item: (v: unknown) => v is T) => (v: unknown): v is T[] => Array.isArray(v) && v.every(item);
export const isIdList = (v: unknown): v is number[] => Array.isArray(v) && v.every(num);
export const isString = (v: unknown): v is string => typeof v === "string";
