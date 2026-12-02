import { useCallback, useSyncExternalStore } from "react";
import { FONTS, LINE_HEIGHTS, PAGE_WIDTHS, SIZES, THEMES, TOKEN_NAMES, WIDTHS, getReaderPrefs, subscribeReader, themeTokens } from "@/lib/readerPrefs";

/** App-wide look, kept on the device and applied to the page before it first paints. */

export type ThemeMode = "dark" | "light" | "system";
export const ACCENTS = {
  blue: { label: "Blue", color: "#3b82f6", on: "#ffffff" },
  indigo: { label: "Indigo", color: "#6366f1", on: "#ffffff" },
  violet: { label: "Violet", color: "#8b5cf6", on: "#ffffff" },
  rose: { label: "Rose", color: "#f43f5e", on: "#ffffff" },
  orange: { label: "Orange", color: "#f97316", on: "#1a1206" },
  amber: { label: "Amber", color: "#f59e0b", on: "#1a1206" },
  emerald: { label: "Emerald", color: "#10b981", on: "#04130d" },
  teal: { label: "Teal", color: "#14b8a6", on: "#04130d" },
} as const;
export type AccentKey = keyof typeof ACCENTS;
export const RADII = { sharp: "0.125rem", default: "0.375rem", round: "0.75rem" } as const;

export type Appearance = { theme: ThemeMode; accent: AccentKey; radius: keyof typeof RADII; motion: boolean };
export const DEFAULT_APPEARANCE: Appearance = { theme: "dark", accent: "blue", radius: "default", motion: true };

export function cleanAppearance(raw: unknown): Appearance {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_APPEARANCE;
  return {
    theme: r.theme === "dark" || r.theme === "light" || r.theme === "system" ? r.theme : d.theme,
    accent: (r.accent as string) in ACCENTS ? (r.accent as AccentKey) : d.accent,
    radius: (r.radius as string) in RADII ? (r.radius as keyof typeof RADII) : d.radius,
    motion: typeof r.motion === "boolean" ? r.motion : d.motion,
  };
}

const KEY = "margin_appearance";
const isDark = (t: ThemeMode) => t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

/** Applies the look AND the reading choices to the whole page, so they work on every screen. */
export function applyAppearance(a: Appearance) {
  const root = document.documentElement;
  const accent = ACCENTS[a.accent];
  const rp = getReaderPrefs();
  const rt = rp.theme !== "app" ? THEMES[rp.theme] : null;
  const dark = rt ? rt.dark : isDark(a.theme);
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  const tokens = rt ? themeTokens(rt) : null;
  TOKEN_NAMES.forEach((n) => (tokens ? root.style.setProperty(n, tokens[n]) : root.style.removeProperty(n)));
  root.style.setProperty("--primary", accent.color);
  root.style.setProperty("--ring", accent.color);
  root.style.setProperty("--primary-foreground", accent.on);
  root.style.setProperty("--radius", RADII[a.radius]);
  root.style.setProperty("--font-sans", FONTS[rp.font].stack);
  root.style.fontSize = `${SIZES[rp.size]}px`;
  root.style.setProperty("--r-lh", String(LINE_HEIGHTS[rp.lh]));
  root.style.setProperty("--r-measure", WIDTHS[rp.width]);
  root.style.setProperty("--page-max", PAGE_WIDTHS[rp.width]);
  root.toggleAttribute("data-focus", rp.focus);
  root.toggleAttribute("data-hyphens", rp.hyphens);
  root.toggleAttribute("data-reduce-motion", !a.motion);
}

let current: Appearance = (() => {
  try { return cleanAppearance(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { return DEFAULT_APPEARANCE; }
})();
const listeners = new Set<() => void>();
applyAppearance(current);
subscribeReader(() => applyAppearance(current));
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => current.theme === "system" && applyAppearance(current));

export function useAppearance() {
  const appearance = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => current);
  const setAppearance = useCallback((patch: Partial<Appearance>) => {
    current = cleanAppearance({ ...current, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage blocked */ }
    applyAppearance(current);
    listeners.forEach((l) => l());
  }, []);
  return { appearance, setAppearance, reset: () => setAppearance(DEFAULT_APPEARANCE) };
}
