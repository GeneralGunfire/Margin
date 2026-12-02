import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Check, Headphones, Pause, Play, SkipBack, SkipForward, SlidersHorizontal, Volume2, X } from "lucide-react";
import { RATES, speech, useSpeech, type Lang } from "@/lib/speech";
import { cn } from "@/lib/utils";

const fmt = (r: number) => `${r}×`;

/**
 * Read aloud for every page. Idle, it is a small "Listen" button in the corner. Playing, it becomes a control bar with
 * play/pause, previous/next block, speed and voice. Works from the voices already on the device.
 */
export default function ReadAloud() {
  const s = useSpeech();
  const { pathname } = useLocation();
  const lang: Lang = pathname.startsWith("/library/afrikaans-fal") ? "af" : "en";
  const [panel, setPanel] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  // leaving the page stops the reading
  useEffect(() => {
    speech.stop();
    setPanel(false);
  }, [pathname]);
  useEffect(() => () => speech.stop(), []);

  // keyboard: Space plays or pauses (not while typing), Escape stops
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (s.status === "idle") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName))) return;
      if (e.key === " ") {
        e.preventDefault();
        speech.toggle(lang);
      } else if (e.key === "Escape") speech.stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s.status, lang]);

  useEffect(() => {
    if (!panel) return;
    const down = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setPanel(false);
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [panel]);

  if (!s.supported) return null;

  if (s.status === "idle") {
    return (
      <button
        type="button"
        onClick={() => speech.start(lang)}
        aria-label="Listen to this page"
        title="Listen to this page"
        className="ui-pop fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background shadow-xl transition-transform hover:scale-[1.03] active:scale-95 sm:bottom-7 sm:right-7"
      >
        <Headphones className="size-[18px]" aria-hidden="true" />
        <span className="hidden sm:inline">Listen</span>
      </button>
    );
  }

  const playing = s.status === "playing";
  const pct = s.total ? Math.round(((s.index + 1) / s.total) * 100) : 0;
  const best = s.voices.slice(0, 12);

  return (
    <div ref={wrap} role="region" aria-label="Read aloud" className="ui-rise fixed inset-x-3 bottom-3 z-40 mx-auto w-auto max-w-xl sm:bottom-6">
      {panel && (
        <div className="ui-pop mb-2 max-h-[55dvh] overflow-y-auto rounded-2xl border border-border bg-background p-4 shadow-2xl">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold">Voice and speed</p>
            <button type="button" onClick={() => setPanel(false)} aria-label="Close" className="grid size-8 place-items-center rounded-md hover:bg-secondary">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Speed</p>
          <div className="mb-5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Speed">
            {RATES.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={s.rate === r} onClick={() => speech.setRate(r)}
                className={cn("h-9 min-w-14 flex-1 rounded-lg border px-2 text-xs font-medium tabular-nums transition-colors", s.rate === r ? "border-transparent bg-foreground text-background" : "border-border hover:bg-secondary")}>
                {fmt(r)}
              </button>
            ))}
          </div>

          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Voice</p>
          {best.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {lang === "af" ? "No Afrikaans voice is installed on this device. Add one in your device's speech settings." : "No voices were found on this device."}
            </p>
          ) : (
            <ul className="space-y-1" role="radiogroup" aria-label="Voice">
              {best.map((v, i) => {
                const on = v.uri === s.voiceUri;
                return (
                  <li key={v.uri}>
                    <div className={cn("flex items-center gap-1 rounded-xl border pr-1 transition-colors", on ? "border-primary bg-primary/10" : "border-transparent hover:bg-secondary")}>
                      <button type="button" role="radio" aria-checked={on} onClick={() => { speech.setVoice(v.uri); speech.preview(v.uri); }} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                        <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                          {on && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{v.name}{i === 0 && <span className="ml-2 text-[10px] font-semibold uppercase tracking-wider text-primary">Best</span>}</span>
                          <span className="block text-[11px] text-muted-foreground">{v.lang}{v.label ? ` · ${v.label}` : ""}{v.local ? "" : " · online"}</span>
                        </span>
                      </button>
                      <button type="button" onClick={() => speech.preview(v.uri)} aria-label={`Hear ${v.name}`} title="Hear a sample" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
                        <Volume2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Voices come from your device. For the most natural sound, use Microsoft Edge (its “Natural” voices) or Chrome, and pick a voice marked Best, Natural or Online.
          </p>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
        <div className="h-1 bg-secondary" role="progressbar" aria-label="Reading progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex items-center gap-1.5 p-2 sm:gap-2 sm:p-2.5">
          <div className="flex shrink-0 items-center gap-0.5">
            <button type="button" onClick={() => speech.skip(-1)} disabled={s.index === 0} aria-label="Previous paragraph" className="grid size-10 place-items-center rounded-full text-foreground transition-colors hover:bg-secondary disabled:opacity-35">
              <SkipBack className="size-[18px]" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => speech.toggle(lang)} aria-label={playing ? "Pause" : "Play"} className="grid size-12 place-items-center rounded-full bg-foreground text-background transition-transform hover:scale-105 active:scale-95">
              {playing ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5 translate-x-0.5" aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => speech.skip(1)} disabled={s.index >= s.total - 1} aria-label="Next paragraph" className="grid size-10 place-items-center rounded-full text-foreground transition-colors hover:bg-secondary disabled:opacity-35">
              <SkipForward className="size-[18px]" aria-hidden="true" />
            </button>
          </div>

          <div className="min-w-0 flex-1 px-1" aria-live="polite">
            <p className="truncate text-xs font-medium text-foreground">{s.text || "Reading…"}</p>
            <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">{playing ? "Reading" : "Paused"} · {s.index + 1} of {s.total}</p>
          </div>

          <button type="button" onClick={() => setPanel((v) => !v)} aria-expanded={panel} aria-label="Voice and speed" className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium tabular-nums transition-colors hover:bg-secondary", panel && "bg-secondary")}>
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            {fmt(s.rate)}
          </button>
          <button type="button" onClick={() => speech.stop()} aria-label="Stop reading" className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
            <X className="size-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
