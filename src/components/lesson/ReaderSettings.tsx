import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_PREFS, FONTS, FONT_KEYS, LINE_HEIGHTS, SIZES, SIZE_LABELS, THEMES, THEME_KEYS, WIDTHS,
  useReaderPrefs, type ReaderPrefs,
} from "@/lib/readerPrefs";

const group = "mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground";
const seg = (on: boolean) =>
  cn("h-9 flex-1 rounded-lg border px-2 text-xs font-medium transition-colors", on ? "border-transparent bg-foreground text-background" : "border-border hover:bg-secondary");
const choice = (on: boolean) => cn("rounded-lg border transition-colors", on ? "border-primary ring-1 ring-primary" : "border-border hover:bg-secondary");

/** "Aa" button with a popover to change how lessons look and read. Changes apply at once. */
export function ReaderSettings() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="reader-settings"
        aria-label="Reading settings"
        title="Reading settings"
        onClick={() => setOpen((v) => !v)}
        className={cn("grid h-8 min-w-8 place-items-center rounded-full border border-transparent px-2 text-sm font-semibold transition-colors hover:bg-secondary", open && "bg-secondary")}
      >
        Aa
      </button>
      {open && (
        <div
          id="reader-settings"
          role="dialog"
          aria-label="Reading settings"
          className="ui-pop fixed inset-x-3 top-16 z-50 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border border-border bg-background p-5 text-foreground shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[26rem]"
        >
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold">Reading settings</p>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-md hover:bg-secondary">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <ReadingPanel />
        </div>
      )}
    </div>
  );
}

export function ReadingPanel() {
  const { prefs, setPrefs, reset } = useReaderPrefs();
  const switches: [keyof Pick<ReaderPrefs, "progress" | "focus" | "hyphens">, string, string][] = [
    ["progress", "Lesson progress bar", "A thin line showing how far through a lesson you are."],
    ["focus", "Focus mode", "Fades the lesson paragraphs you are not pointing at."],
    ["hyphens", "Hyphenate long words", "Fewer ragged lines in narrow columns."],
  ];
  return (
    <div className="space-y-6">
      <div>
        <p className={group}>Background</p>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Background">
          {THEME_KEYS.map((k) => {
            const t = k === "app" ? null : THEMES[k];
            const on = prefs.theme === k;
            return (
              <button key={k} type="button" role="radio" aria-checked={on} title={t ? t.hint : "Follows Margin's light or dark theme"} onClick={() => setPrefs({ theme: k })} className={cn("relative flex flex-col items-center gap-1.5 p-1.5 text-[11px] font-medium", choice(on))}>
                <span
                  className={cn("grid h-9 w-full place-items-center rounded-md border text-sm font-semibold", !t && "border-border bg-background text-foreground")}
                  style={t ? { background: t.bg, color: t.fg, borderColor: t.line } : undefined}
                >
                  Aa
                </span>
                {t ? t.label : "Margin"}
                {on && <Check className="absolute right-1 top-1 size-3.5 rounded-full bg-primary p-0.5 text-primary-foreground" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className={group}>Typeface</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Typeface">
          {FONT_KEYS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={prefs.font === f} onClick={() => setPrefs({ font: f })} className={cn("px-3 py-2 text-left", choice(prefs.font === f))} style={{ fontFamily: FONTS[f].stack }}>
              <span className="block text-lg leading-none">Ag</span>
              <span className="mt-1 block text-[11px]">{FONTS[f].label}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className={group}>Text size · {SIZE_LABELS[prefs.size]}</p>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Smaller text" disabled={prefs.size === 0} onClick={() => setPrefs({ size: prefs.size - 1 })} className="grid size-9 place-items-center rounded-lg border border-border text-xs font-semibold hover:bg-secondary disabled:opacity-40">A</button>
          <input type="range" aria-label="Text size" min={0} max={SIZES.length - 1} step={1} value={prefs.size} onChange={(e) => setPrefs({ size: Number(e.target.value) })} className="flex-1 accent-primary" />
          <button type="button" aria-label="Larger text" disabled={prefs.size === SIZES.length - 1} onClick={() => setPrefs({ size: prefs.size + 1 })} className="grid size-9 place-items-center rounded-lg border border-border text-lg font-semibold hover:bg-secondary disabled:opacity-40">A</button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className={group}>Line spacing</p>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Line spacing">
            {(Object.keys(LINE_HEIGHTS) as (keyof typeof LINE_HEIGHTS)[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={prefs.lh === k} className={seg(prefs.lh === k)} onClick={() => setPrefs({ lh: k })}>
                {k === "snug" ? "Tight" : k === "normal" ? "Normal" : "Airy"}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className={group}>Column width</p>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Column width">
            {(Object.keys(WIDTHS) as (keyof typeof WIDTHS)[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={prefs.width === k} className={seg(prefs.width === k)} onClick={() => setPrefs({ width: k })}>
                {k === "narrow" ? "Narrow" : k === "normal" ? "Medium" : "Wide"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {switches.map(([k, label, hint]) => (
          <label key={k} className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 size-4 accent-primary" checked={prefs[k]} onChange={(e) => setPrefs({ [k]: e.target.checked })} />
            <span>
              <span className="font-medium">{label}</span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <p className="text-xs text-muted-foreground">Saved on this device.</p>
        <button type="button" className="text-xs underline underline-offset-4 hover:text-foreground" onClick={() => setPrefs(DEFAULT_PREFS)} disabled={JSON.stringify(prefs) === JSON.stringify(DEFAULT_PREFS)}>
          Reset to default
        </button>
      </div>
    </div>
  );
}
