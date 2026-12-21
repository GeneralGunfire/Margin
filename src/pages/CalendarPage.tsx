import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import FullCalendar from "@fullcalendar/react";
import { useRef } from "react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import * as store from "@/lib/store";
import type { EventRow } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { textOn } from "@/lib/utils";
import { addDays, dayKey, fromInput, toInput, todayKey } from "@/lib/cal";
import { relativeDay } from "@/lib/stats";
import { Btn } from "@/components/ui/btn";
import { PageHead, SectionHead } from "@/components/page";
import { Input, Textarea } from "@/components/ui/ui";
import { Select } from "@/components/ui/select";
import { Dialog } from "@/components/ui/dialog";
import { DateTimeField } from "@/components/ui/datetime-field";
import { Note } from "@/components/ui/note";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";

const KINDS = [
  { value: "study", label: "Study session" },
  { value: "test", label: "Test" },
  { value: "exam", label: "Exam" },
  { value: "deadline", label: "Deadline" },
] as const;

type Draft = { id?: string; title: string; kind: EventRow["kind"]; subject_id: string; start: string; end: string; notes: string; all_day: boolean };

function Labelled({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

export default function CalendarPage() {
  const { mySubjects, subjects, profile } = useAuth();
  const pid = profile!.id;
  const [events, setEvents] = useState<EventRow[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const cal = useRef<FullCalendar>(null);
  const [title, setTitle] = useState("");
  const [view, setView] = useState<"dayGridMonth" | "timeGridWeek" | "timeGridDay">("dayGridMonth");
  const changeView = (v: typeof view) => {
    setView(v);
    cal.current?.getApi().changeView(v);
  };

  const load = useCallback(async () => setEvents(await store.listEvents(pid)), [pid]);
  useEffect(() => {
    void load();
    return store.subscribe(() => void load());
  }, [load]);

  const color = (id: number | null) => subjects.find((s) => s.id === id)?.color ?? "#a0a0a0";
  const hidden = new Set(subjects.filter((s) => !mySubjects.includes(s)).map((s) => s.id));

  const blank = (day: string): Draft => ({ title: "", kind: "study", subject_id: "", start: `${day.slice(0, 10)}T16:00`, end: "", notes: "", all_day: false });
  const close = () => {
    setDraft(null);
    setErr(null);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setErr(null);
    if (!draft.title.trim()) return setErr("Give the event a title.");
    const startDay = draft.start.slice(0, 10);
    const endDay = draft.end.slice(0, 10);
    if (draft.all_day ? draft.end && endDay < startDay : draft.end && draft.end <= draft.start)
      return setErr("The end time must be after the start.");
    setSaving(true);
    const row = {
      title: draft.title.trim(),
      kind: draft.kind,
      subject_id: draft.subject_id ? Number(draft.subject_id) : null,
      starts_at: fromInput(draft.all_day ? `${startDay}T00:00` : draft.start),
      ends_at: draft.end ? fromInput(draft.all_day ? `${endDay}T23:59` : draft.end) : null,
      all_day: draft.all_day,
      notes: draft.notes || null,
    };
    try {
      await store.saveEvent(pid, row, draft.id);
      close();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const del = async () => {
    if (!draft?.id) return;
    try {
      await store.deleteEvent(pid, draft.id);
      close();
    } catch (error) {
      setErr((error as Error).message);
    }
  };

  const visible = useMemo(() => events.filter((e) => !e.subject_id || !hidden.has(e.subject_id)), [events, subjects, mySubjects]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = new Date();
  const nextExam = visible.find((e) => (e.kind === "exam" || e.kind === "test") && new Date(e.starts_at) >= now);
  const lastMoment = (e: EventRow) => (e.all_day ? new Date(fromInput(`${dayKey(e.ends_at ?? e.starts_at)}T23:59`)) : new Date(e.ends_at ?? e.starts_at));
  const upcoming = visible.filter((e) => lastMoment(e) >= now).slice(0, 6);

  const edit = (e: EventRow) =>
    setDraft({
      id: e.id,
      title: e.title,
      kind: e.kind,
      subject_id: e.subject_id ? String(e.subject_id) : "",
      start: toInput(e.starts_at),
      end: e.ends_at ? toInput(e.ends_at) : "",
      notes: e.notes ?? "",
      all_day: e.all_day,
    });

  return (
    <div className="space-y-10">
      <PageHead kicker="Calendar" title={title || "Calendar"} sub={nextExam ? `Next ${nextExam.kind}: ${nextExam.title}, ${relativeDay(nextExam.starts_at).toLowerCase()}.` : "Exams, tests, study sessions and deadlines. Private to you."}>
        <div className="flex items-center gap-1">
          <Btn size="icon-sm" variant="outline" aria-label="Previous" onClick={() => cal.current?.getApi().prev()}><ChevronLeft aria-hidden="true" /></Btn>
          <Btn size="sm" variant="outline" onClick={() => cal.current?.getApi().today()}>Today</Btn>
          <Btn size="icon-sm" variant="outline" aria-label="Next" onClick={() => cal.current?.getApi().next()}><ChevronRight aria-hidden="true" /></Btn>
        </div>
        <div className="flex gap-1 rounded-full border border-border p-1" role="group" aria-label="Calendar view">
          {([["dayGridMonth", "Month"], ["timeGridWeek", "Week"], ["timeGridDay", "Day"]] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => changeView(v)}
              className={"rounded-full px-3.5 py-1 text-xs font-medium transition-colors " + (view === v ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
              {l}
            </button>
          ))}
        </div>
        <Btn size="sm" variant="primary" onClick={() => setDraft(blank(todayKey()))}>
          <Plus aria-hidden="true" /> Add event
        </Btn>
      </PageHead>

      <div className="grid gap-8 xl:grid-cols-[1fr_20rem]">
      <div className="min-w-0">
        {err && !draft && <Note className="mb-3 mt-0">{err}</Note>}
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          headerToolbar={false}
          datesSet={(a) => setTitle(a.view.title)}
          ref={cal}
          height="auto"
          firstDay={1}
          events={visible.map((e) => {
            const c = color(e.subject_id);
            return {
              id: e.id,
              title: e.title,
              allDay: e.all_day,
              start: e.all_day ? dayKey(e.starts_at) : e.starts_at,
              // FullCalendar treats an all-day end as exclusive.
              end: e.ends_at ? (e.all_day ? addDays(dayKey(e.ends_at), 1) : e.ends_at) : undefined,
              backgroundColor: c,
              textColor: textOn(c),
            };
          })}
          dateClick={(i) => setDraft(blank(i.dateStr))}
          eventClick={(i) => {
            const e = events.find((x) => x.id === i.event.id);
            if (e) edit(e);
          }}
        />
      </div>

      <aside>
        {nextExam && (
          <div className="mb-6 rounded-2xl bg-primary/10 p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-primary">Next {nextExam.kind}</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{nextExam.title}</p>
            <p className="text-xs text-muted-foreground">{relativeDay(nextExam.starts_at)}</p>
          </div>
        )}
        <SectionHead title="Coming up" />
        {upcoming.length > 0 ? (
          <ol className="space-y-4">
            {upcoming.map((e) => {
              const dt = new Date(e.starts_at);
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => edit(e)} className="group flex w-full items-center gap-3.5 text-left">
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-center leading-none text-foreground" style={{ background: `color-mix(in srgb, ${color(e.subject_id)} 26%, var(--secondary))` }}>
                      <span>
                        <span className="block text-lg font-semibold tabular-nums">{dt.getDate()}</span>
                        <span className="mt-0.5 block text-[9px] uppercase tracking-wider opacity-70">{dt.toLocaleDateString(undefined, { month: "short" })}</span>
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">{e.title}</span>
                      <span className="mt-0.5 block truncate text-xs capitalize text-muted-foreground">
                        {e.kind} · {relativeDay(e.starts_at).toLowerCase()}
                        {!e.all_day && ` · ${dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing coming up. Click a day to add an event.</p>
        )}
      </aside>
      </div>

      <Dialog
        open={!!draft}
        onClose={close}
        title={draft?.id ? "Edit event" : "New event"}
        size="sm"
        notice={err}
        footer={
          draft && (
            <>
              {draft.id && (
                <Btn variant="destructive" className="mr-auto" onClick={del}>
                  <Trash2 aria-hidden="true" /> Delete
                </Btn>
              )}
              <Btn variant="ghost" onClick={close}>Cancel</Btn>
              <Btn type="submit" variant="primary" form="event-form" loading={saving}>Save</Btn>
            </>
          )
        }
      >
        {draft && (
          <form id="event-form" onSubmit={save} noValidate className="flex flex-col gap-4">
            <Labelled label="Title" htmlFor="ev-title">
              <Input id="ev-title" data-autofocus className="h-9 rounded-md" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Labelled>
            <div className="grid grid-cols-2 gap-3">
              <Labelled label="Type">
                <Select value={draft.kind} onChange={(v) => setDraft({ ...draft, kind: v })} options={[...KINDS]} aria-label="Type" />
              </Labelled>
              <Labelled label="Subject">
                <Select
                  value={draft.subject_id}
                  onChange={(v) => setDraft({ ...draft, subject_id: v })}
                  options={[{ value: "", label: "None" }, ...mySubjects.map((s) => ({ value: String(s.id), label: s.name }))]}
                  aria-label="Subject"
                />
              </Labelled>
            </div>
            <Checkbox checked={draft.all_day} onChange={(v) => setDraft({ ...draft, all_day: v })} className="items-center">All day</Checkbox>
            <Labelled label="Starts">
              {draft.all_day ? (
                <DatePicker aria-label="Start, date" value={draft.start.slice(0, 10)} onChange={(d) => setDraft({ ...draft, start: `${d}T16:00` })} />
              ) : (
                <DateTimeField label="Start" value={draft.start} onChange={(v) => setDraft({ ...draft, start: v })} />
              )}
            </Labelled>
            <Labelled label="Ends (optional)">
              {draft.all_day ? (
                <DatePicker aria-label="End, date" clearable value={draft.end.slice(0, 10)} onChange={(d) => setDraft({ ...draft, end: d ? `${d}T17:00` : "" })} />
              ) : (
                <DateTimeField label="End" clearable value={draft.end} defaultTime="17:00" onChange={(v) => setDraft({ ...draft, end: v })} />
              )}
            </Labelled>
            <Labelled label="Notes (optional)" htmlFor="ev-notes">
              <Textarea id="ev-notes" rows={2} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </Labelled>
          </form>
        )}
      </Dialog>
    </div>
  );
}
