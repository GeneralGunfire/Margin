export type Subject = { id: number; slug: string; name: string; color: string; sort: number };
export type Profile = {
  id: string;
  display_name: string;
  public_tag: string;
  avatar_url: string | null; // small resized data URL
  legacy_id?: string; // id in the old database, set by the one-time import
};
export type Progress = {
  user_id: string;
  lesson_id: string;
  done: boolean;
  flagged: boolean;
  note: string | null;
  updated_at: string;
};
export type EventRow = {
  id: string;
  user_id: string;
  subject_id: number | null;
  title: string;
  kind: "exam" | "test" | "study" | "deadline";
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  notes: string | null;
  created_at: string;
};
export type Paper = {
  id: string;
  file_path: string; // key of the PDF in IndexedDB
  title: string | null;
  subject_id: number;
  year: number;
  paper: number;
  term: number | null;
  type: "paper" | "memo";
  uploaded_by: string;
  created_at: string;
};
