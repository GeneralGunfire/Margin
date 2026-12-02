import { useCallback, useSyncExternalStore } from "react";

/** How a student likes to read lessons. Kept on the device. Adapted from SAIRE's reader settings. */

export type ThemeKey = "app" | "paper" | "white" | "sepia" | "grey" | "dark" | "night";
export type ReaderTheme = { label: string; hint: string; bg: string; surface: string; fg: string; muted: string; line: string; accent: string; dark: boolean };

/** "app" follows Margin's own light or dark theme; the rest recolour the lesson only. */
export const THEMES: Record<Exclude<ThemeKey, "app">, ReaderTheme> = {
  paper: { label: "Paper", hint: "Warm white", bg: "#f6f4ee", surface: "#ece9e0", fg: "#1f1e1c", muted: "#5f5b53", line: "#dcd8cc", accent: "#1d4ed8", dark: false },
  white: { label: "White", hint: "Plain and bright", bg: "#ffffff", surface: "#f3f3f1", fg: "#171717", muted: "#585858", line: "#e3e3e0", accent: "#1d4ed8", dark: false },
  sepia: { label: "Sepia", hint: "Soft and warm", bg: "#f1e6d0", surface: "#e6d8bb", fg: "#3b2f1e", muted: "#6c5a40", line: "#d5c49f", accent: "#1e40af", dark: false },
  grey: { label: "Grey", hint: "Low glare", bg: "#e4e4e2", surface: "#d6d6d3", fg: "#1c1c1c", muted: "#515151", line: "#c4c4c0", accent: "#1d4ed8", dark: false },
  dark: { label: "Dark", hint: "Charcoal, for evenings", bg: "#1f1e1c", surface: "#2b2a27", fg: "#ece9e1", muted: "#a8a398", line: "#3a3935", accent: "#7aa7ff", dark: true },
  night: { label: "Night", hint: "True black", bg: "#000000", surface: "#141414", fg: "#d9d6cf", muted: "#97938a", line: "#262626", accent: "#7aa7ff", dark: true },
};
export const THEME_KEYS = ["app", ...Object.keys(THEMES)] as ThemeKey[];

const SANS = "ui-sans-serif, system-ui, sans-serif";
export const FONTS = {
  geist: { label: "Geist", stack: `"Geist Variable", ${SANS}` },
  inter: { label: "Inter", stack: `"Inter Variable", ${SANS}` },
  public: { label: "Public Sans", stack: `"Public Sans Variable", ${SANS}` },
  dm: { label: "DM Sans", stack: `"DM Sans Variable", ${SANS}` },
  source: { label: "Source Sans", stack: `"Source Sans 3 Variable", ${SANS}` },
  serif: { label: "Serif", stack: "Georgia, 'Times New Roman', serif" },
} as const;
export type FontKey = keyof typeof FONTS;
export const FONT_KEYS = Object.keys(FONTS) as FontKey[];

export const SIZES = [15, 16, 17.5, 19, 21] as const;
export const SIZE_LABELS = ["Small", "Default", "Large", "Larger", "Largest"];
/** Maths needs generous line height, so even "Tight" is roomy. */
export const LINE_HEIGHTS = { snug: 1.8, normal: 2, relaxed: 2.25 } as const;
export const WIDTHS = { narrow: "34rem", normal: "42rem", wide: "52rem" } as const;

export type ReaderPrefs = {
  theme: ThemeKey; font: FontKey; size: number; lh: keyof typeof LINE_HEIGHTS; width: keyof typeof WIDTHS;
  progress: boolean; focus: boolean; hyphens: boolean;
};
export const DEFAULT_PREFS: ReaderPrefs = { theme: "app", font: "geist", size: 1, lh: "normal", width: "normal", progress: true, focus: false, hyphens: false };

export function cleanPrefs(raw: unknown): ReaderPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_PREFS;
  return {
    theme: THEME_KEYS.includes(r.theme as ThemeKey) ? (r.theme as ThemeKey) : d.theme,
    font: FONT_KEYS.includes(r.font as FontKey) ? (r.font as FontKey) : d.font,
    size: Number.isInteger(r.size) && (r.size as number) >= 0 && (r.size as number) < SIZES.length ? (r.size as number) : d.size,
    lh: r.lh === "snug" || r.lh === "normal" || r.lh === "relaxed" ? r.lh : d.lh,
    width: r.width === "narrow" || r.width === "normal" || r.width === "wide" ? r.width : d.width,
    progress: typeof r.progress === "boolean" ? r.progress : d.progress,
    focus: typeof r.focus === "boolean" ? r.focus : d.focus,
    hyphens: typeof r.hyphens === "boolean" ? r.hyphens : d.hyphens,
  };
}

/** Colour tokens a chosen background overrides on the whole page. The accent colour is never touched. */
export const TOKEN_NAMES = [
  "--background", "--card", "--secondary", "--muted", "--foreground", "--card-foreground", "--secondary-foreground",
  "--muted-foreground", "--border", "--input", "--accent", "--accent-foreground", "--dg-bg", "--dg-line", "--dg-text",
] as const;

export function themeTokens(t: ReaderTheme): Record<(typeof TOKEN_NAMES)[number], string> {
  return {
    "--background": t.bg, "--card": t.surface, "--secondary": t.surface, "--muted": t.surface,
    "--foreground": t.fg, "--card-foreground": t.fg, "--secondary-foreground": t.fg,
    "--muted-foreground": t.muted, "--border": t.line, "--input": t.line,
    "--accent": t.surface, "--accent-foreground": t.fg, "--dg-bg": t.surface, "--dg-line": t.muted, "--dg-text": t.fg,
  };
}

/** Page width for each "column width" choice (lessons use the narrower reading measure). */
export const PAGE_WIDTHS = { narrow: "60rem", normal: "68rem", wide: "84rem" } as const;

const KEY = "margin_reader_prefs";
let current: ReaderPrefs = (() => {
  try { return cleanPrefs(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { return DEFAULT_PREFS; }
})();
const listeners = new Set<() => void>();
export const getReaderPrefs = () => current;
export const subscribeReader = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };

export function useReaderPrefs() {
  const prefs = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => current,
  );
  const setPrefs = useCallback((patch: Partial<ReaderPrefs>) => {
    current = cleanPrefs({ ...current, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage blocked */ }
    listeners.forEach((l) => l());
  }, []);
  return { prefs, setPrefs, reset: () => setPrefs(DEFAULT_PREFS) };
}
