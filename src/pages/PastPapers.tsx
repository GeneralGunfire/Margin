import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Download, Eye, FileText, Plus, Search, Trash2, X } from "lucide-react";
import * as store from "@/lib/store";
import type { Paper, Profile } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { Btn } from "@/components/ui/btn";
import { Select } from "@/components/ui/select";
import { FileField } from "@/components/ui/file-field";
import { Note } from "@/components/ui/note";
import { Loading } from "@/components/ui/loading";
import { PageHead, Quiet } from "@/components/page";
import { Dialog } from "@/components/ui/dialog";

const thisYear = new Date().getFullYear();
const MAX_PDF_BYTES = 30 * 1024 * 1024;
const TERMS = [{ value: "", label: "No term" }, ...[1, 2, 3, 4].map((t) => ({ value: String(t), label: `Term ${t}` }))];
const TYPES = [
  { value: "paper", label: "Paper" },
  { value: "memo", label: "Memo" },
];

function Labelled({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

export default function PastPapers() {
  const { mySubjects, subjects, profile } = useAuth();
  const uid = profile!.id;
  const [papers, setPapers] = useState<Paper[] | null>(null);
  const [people, setPeople] = useState<Record<string, Profile>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [toDelete, setToDelete] = useState<Paper | null>(null);
  const [f, setF] = useState({ subject: "", year: "", type: "", term: "", q: "" });
  const [up, setUp] = useState({ file: null as File | null, subject: "", year: String(thisYear - 1), paper: "1", term: "", type: "paper" });

  const load = useCallback(async () => {
    setPapers(await store.listPapers());
    setPeople(Object.fromEntries((await store.listProfiles()).map((x) => [x.id, x])));
  }, []);
  useEffect(() => {
    void load();
    return store.subscribe(() => void load());
  }, [load]);

  const subj = (id: number) => subjects.find((s) => s.id === id);
  const myIds = useMemo(() => new Set(mySubjects.map((s) => s.id)), [mySubjects]);

  const shown = (papers ?? []).filter((p) => {
    if (!myIds.has(p.subject_id)) return false;
    if (f.subject && p.subject_id !== Number(f.subject)) return false;
    if (f.year && p.year !== Number(f.year)) return false;
    if (f.type && p.type !== f.type) return false;
    if (f.term && p.term !== Number(f.term)) return false;
    if (f.q) {
      const hay = `${subj(p.subject_id)?.name} ${p.year} paper ${p.paper} ${p.title ?? ""} ${people[p.uploaded_by]?.display_name ?? ""}`.toLowerCase();
      if (!hay.includes(f.q.toLowerCase())) return false;
    }
    return true;
  });

  const groups = mySubjects
    .map((sb) => ({ s: sb, items: shown.filter((p) => p.subject_id === sb.id).sort((a, b) => b.year - a.year || a.paper - b.paper) }))
    .filter((g) => g.items.length > 0);
  const years = [...new Set((papers ?? []).map((p) => p.year))].sort((a, b) => b - a);
  const subjectOptions = mySubjects.map((s) => ({ value: String(s.id), label: s.name }));
  const hasFilters = !!(f.subject || f.year || f.type || f.term || f.q);

  const open = async (p: Paper, download: boolean) => {
    setErr(null);
    // Open the tab while the click is still "live", or the browser blocks it.
    const tab = download ? null : window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const url = URL.createObjectURL(await store.paperFile(p));
      if (tab) tab.location.href = url;
      else {
        const a = document.createElement("a");
        a.href = url;
        a.download = p.title ?? "paper.pdf";
        a.click();
      }
      // A viewer tab needs the URL for a while; a download only needs it to start.
      setTimeout(() => URL.revokeObjectURL(url), tab ? 60_000 : 1_000);
    } catch (e) {
      tab?.close();
      setErr((e as Error).message);
    }
  };

  const remove = async (p: Paper) => {
    setToDelete(null);
    try {
      await store.deletePaper(uid, p.id);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const upload = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!up.file) return setErr("Choose a PDF to upload.");
    if (up.file.type !== "application/pdf") return setErr("That file isn't a PDF.");
    if (up.file.size > MAX_PDF_BYTES) return setErr("That PDF is larger than 30 MB.");
    if (!up.subject) return setErr("Choose a subject.");
    setBusy(true);
    try {
      await store.addPaper(
        uid,
        {
          title: up.file.name,
          subject_id: Number(up.subject),
          year: Number(up.year),
          paper: Number(up.paper),
          term: up.term ? Number(up.term) : null,
          type: up.type as Paper["type"],
        },
        up.file,
      );
      setUp({ ...up, file: null });
      setShowUpload(false);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-10">
      <PageHead kicker="Past papers" title="Papers and memos" sub={papers ? `${shown.length} of ${papers.filter((p) => myIds.has(p.subject_id)).length} shown. Shared privately between you.` : "Shared privately between you."}>
        <Btn size="sm" variant={showUpload ? "secondary" : "primary"} onClick={() => setShowUpload((v) => !v)} aria-expanded={showUpload}>
          {showUpload ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}
          {showUpload ? "Close" : "Upload paper"}
        </Btn>
      </PageHead>

      {showUpload && (
        <section aria-label="Upload paper" className="rounded-lg border border-border p-5">
          <form onSubmit={upload} className="grid gap-4 sm:grid-cols-4">
            <div className="sm:col-span-4">
              <FileField file={up.file} onChange={(file) => setUp({ ...up, file })} accept="application/pdf" hint="PDF, up to 30 MB" />
            </div>
            <div className="sm:col-span-2">
              <Labelled label="Subject">
                <Select value={up.subject} onChange={(v) => setUp({ ...up, subject: v })} options={subjectOptions} placeholder="Choose a subject" aria-label="Subject" />
              </Labelled>
            </div>
            <Labelled label="Year" htmlFor="up-year">
              <input
                id="up-year"
                type="number"
                min={2000}
                max={thisYear + 1}
                value={up.year}
                onChange={(e) => setUp({ ...up, year: e.target.value })}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm transition-colors hover:border-muted-foreground/60 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring"
                required
              />
            </Labelled>
            <Labelled label="Paper" htmlFor="up-paper">
              <input
                id="up-paper"
                type="number"
                min={1}
                max={9}
                value={up.paper}
                onChange={(e) => setUp({ ...up, paper: e.target.value })}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm transition-colors hover:border-muted-foreground/60 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring"
                required
              />
            </Labelled>
            <Labelled label="Term">
              <Select value={up.term} onChange={(v) => setUp({ ...up, term: v })} options={TERMS} aria-label="Term" />
            </Labelled>
            <Labelled label="Type">
              <Select value={up.type} onChange={(v) => setUp({ ...up, type: v })} options={TYPES} aria-label="Type" />
            </Labelled>
            <div className="flex items-end sm:col-span-2">
              <Btn type="submit" variant="primary" size="sm" loading={busy}>
                {busy ? "Uploading" : "Upload PDF"}
              </Btn>
            </div>
          </form>
          {err && <Note className="mt-4">{err}</Note>}
        </section>
      )}

      {!showUpload && err && <Note>{err}</Note>}

      <Dialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this paper?"
        size="sm"
        footer={
          <>
            <Btn variant="ghost" onClick={() => setToDelete(null)}>Cancel</Btn>
            <Btn variant="destructive" onClick={() => toDelete && remove(toDelete)}>
              <Trash2 aria-hidden="true" /> Delete
            </Btn>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          {toDelete ? `${subj(toDelete.subject_id)?.name} ${toDelete.year}, paper ${toDelete.paper}` : ""} will be removed for everyone. This can't be undone.
        </p>
      </Dialog>

      <section className="space-y-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              placeholder="Search papers"
              aria-label="Search papers"
              value={f.q}
              onChange={(e) => setF({ ...f, q: e.target.value })}
              className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs placeholder:text-muted-foreground transition-colors hover:border-muted-foreground/60 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <Select value={f.subject} onChange={(v) => setF({ ...f, subject: v })} aria-label="Subject" options={[{ value: "", label: "All subjects" }, ...subjectOptions]} />
            </div>
            <div className="w-28">
              <Select value={f.year} onChange={(v) => setF({ ...f, year: v })} aria-label="Year" options={[{ value: "", label: "All years" }, ...years.map((y) => ({ value: String(y), label: String(y) }))]} />
            </div>
            <div className="w-28">
              <Select value={f.term} onChange={(v) => setF({ ...f, term: v })} aria-label="Term" options={[{ value: "", label: "All terms" }, ...TERMS.slice(1)]} />
            </div>
            <div className="w-36">
              <Select value={f.type} onChange={(v) => setF({ ...f, type: v })} aria-label="Type" options={[{ value: "", label: "Papers & memos" }, { value: "paper", label: "Papers" }, { value: "memo", label: "Memos" }]} />
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={() => setF({ subject: "", year: "", type: "", term: "", q: "" })}
                className="px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {papers === null ? (
          <Loading variant="rows" rows={4} />
        ) : shown.length === 0 ? (
          <div className="pt-2">
            <Quiet
              icon={<FileText className="size-4" />}
              title={papers.length ? "No papers match" : "No papers yet"}
              note={papers.length ? "Try clearing a filter." : "Upload your first paper or memo to keep it here."}
            />
          </div>
        ) : (
          <div className="space-y-10">
            {groups.map(({ s, items }) => (
              <section key={s?.id ?? "x"} aria-label={s?.name}>
                <h2 className="mb-1 flex items-center gap-3 text-lg font-semibold tracking-tight">
                  <span className="grid size-8 place-items-center rounded-lg text-xs font-bold" style={{ background: `color-mix(in srgb, ${s?.color ?? "#888"} 24%, transparent)`, color: s?.color }}>{(s?.name ?? "?").slice(0, 1)}</span>
                  {s?.name}
                  <span className="text-xs font-normal text-muted-foreground">{items.length} {items.length === 1 ? "file" : "files"}</span>
                </h2>
                <table className="w-full text-sm">
                  <thead className="sr-only"><tr><th>Year</th><th>Paper</th><th>Type</th><th>Uploaded by</th><th>Actions</th></tr></thead>
                  <tbody>
                    {items.map((p) => (
                      <tr key={p.id} className="group border-b border-border transition-colors hover:bg-secondary/30">
                        <td className="w-16 py-3.5 pr-3 font-semibold tabular-nums text-foreground">{p.year}</td>
                        <td className="py-3.5 pr-3 text-foreground">
                          Paper {p.paper}{p.term ? <span className="text-muted-foreground"> · Term {p.term}</span> : null}
                        </td>
                        <td className="hidden py-3.5 pr-3 sm:table-cell">
                          <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-medium " + (p.type === "memo" ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground")}>{p.type === "memo" ? "Memo" : "Paper"}</span>
                        </td>
                        <td className="hidden py-3.5 pr-3 text-xs text-muted-foreground md:table-cell">
                          {people[p.uploaded_by]?.display_name || "Unknown"} · {new Date(p.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-2 text-right">
                          <span className="inline-flex items-center gap-0.5">
                            <Btn size="sm" variant="ghost" onClick={() => open(p, false)}><Eye aria-hidden="true" /> <span className="hidden sm:inline">View</span></Btn>
                            <Btn size="sm" variant="ghost" onClick={() => open(p, true)} aria-label="Download"><Download aria-hidden="true" /></Btn>
                            {p.uploaded_by === uid && (
                              <Btn variant="destructive" size="icon-sm" onClick={() => setToDelete(p)} aria-label="Delete paper"><Trash2 aria-hidden="true" /></Btn>
                            )}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
