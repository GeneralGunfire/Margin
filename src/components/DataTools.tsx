import { useRef, useState } from "react";
import { Download, History, Upload } from "lucide-react";
import { exportData, importData, importLegacy } from "@/lib/store/backup";
import { Btn } from "@/components/ui/btn";
import { Note } from "@/components/ui/note";
import { Dialog } from "@/components/ui/dialog";

/** Export, restore and the one-time old-data import. Used in Settings and on the profile picker. */
export default function DataTools({ canExport = true }: { canExport?: boolean }) {
  const restore = useRef<HTMLInputElement>(null);
  const legacy = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const attempt = async (work: () => Promise<string>) => {
    setMsg(null);
    setBusy(true);
    try {
      setMsg({ ok: true, t: await work() });
    } catch (e) {
      setMsg({ ok: false, t: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const download = () =>
    attempt(async () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(await exportData())], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `margin-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return "Backup downloaded. It includes your uploaded papers.";
    });

  const file = (ref: typeof restore, onFile: (f: File) => void) => (
    <input ref={ref} type="file" accept=".json,application/json" className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) onFile(f);
      }} />
  );

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {canExport && (
          <Btn size="sm" variant="secondary" onClick={download} disabled={busy}>
            <Download aria-hidden="true" /> Export data
          </Btn>
        )}
        <Btn size="sm" variant="secondary" onClick={() => restore.current?.click()} disabled={busy}>
          <Upload aria-hidden="true" /> Import data
        </Btn>
        <Btn size="sm" variant="ghost" onClick={() => legacy.current?.click()} disabled={busy}>
          <History aria-hidden="true" /> Import old data
        </Btn>
      </div>
      {file(restore, setPending)}
      {file(legacy, (f) =>
        void attempt(async () => {
          const r = await importLegacy(await f.text());
          return `Imported ${r.profiles} profile${r.profiles === 1 ? "" : "s"} and ${r.lessons} lesson record${r.lessons === 1 ? "" : "s"}.`;
        }),
      )}
      {msg && <Note ok={msg.ok}>{msg.t}</Note>}
      <Dialog open={!!pending} onClose={() => setPending(null)} title="Replace all data?" size="sm"
        footer={
          <>
            <Btn variant="ghost" onClick={() => setPending(null)}>Cancel</Btn>
            <Btn variant="destructive" onClick={() => {
              const f = pending!;
              setPending(null);
              void attempt(async () => {
                await importData(await f.text());
                return "Backup restored.";
              });
            }}>Replace</Btn>
          </>
        }>
        <p className="text-sm text-muted-foreground">Everything in this browser is replaced by the contents of {pending?.name}.</p>
      </Dialog>
    </div>
  );
}
