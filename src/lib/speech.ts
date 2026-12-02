import { useSyncExternalStore } from "react";

/**
 * Read aloud. Uses the voices already on the student's device (the browser's speech engine), so it needs no
 * account and no internet unless the chosen voice is an online one. The page is read block by block; the block being
 * read is highlighted. Long blocks are split into sentences so no browser cuts the voice off part-way.
 */

export type Lang = "en" | "af";
export type VoiceInfo = { uri: string; name: string; lang: string; score: number; label: string; local: boolean };
export type SpeechState = {
  supported: boolean;
  status: "idle" | "playing" | "paused";
  index: number;
  total: number;
  text: string;
  rate: number;
  voiceUri: string | null;
  voices: VoiceInfo[];
  lang: Lang;
};

const KEY = "margin_read_aloud";
export const RATES = [0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75] as const;

type Saved = { rate: number; voices: Partial<Record<Lang, string>> };
const loadSaved = (): Saved => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return { rate: typeof r?.rate === "number" ? r.rate : 1, voices: r?.voices ?? {} };
  } catch {
    return { rate: 1, voices: {} };
  }
};
const saved = loadSaved();
const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* storage blocked */
  }
};

const synth: SpeechSynthesis | null = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

/* ------------------------------ voices ------------------------------ */

const QUALITY: [RegExp, number, string][] = [
  [/natural|neural|multilingual/i, 60, "Natural"],
  [/online/i, 40, "Online"],
  [/premium|enhanced|siri/i, 35, "Enhanced"],
  [/google/i, 30, "Google"],
  [/microsoft/i, 15, ""],
  [/samantha|daniel|karen|moira|tessa|serena|fiona|oliver|aria|jenny|guy|libby|sonia|ryan|leah|luke/i, 12, ""],
];
const LOW = /espeak|festival|compact|novelty|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|pipe organ|trinoids|whisper|zarvox|albert|fred|junior|kathy|ralph|organ/i;

function rank(v: SpeechSynthesisVoice, lang: Lang): VoiceInfo | null {
  const l = v.lang.replace("_", "-").toLowerCase();
  if (lang === "af" ? !l.startsWith("af") : !l.startsWith("en")) return null;
  let score = 0;
  let label = "";
  for (const [re, pts, name] of QUALITY) if (re.test(v.name)) {
    score += pts;
    if (name && !label) label = name;
  }
  if (LOW.test(v.name)) score -= 50;
  if (lang === "en") score += l === "en-za" ? 25 : l === "en-gb" ? 20 : l === "en-us" ? 14 : l === "en-au" || l === "en-ie" ? 10 : 4;
  if (!v.localService) score += 6; // network voices are usually the better ones
  return { uri: v.voiceURI, name: v.name.replace(/^(Microsoft|Google)\s+/i, "").replace(/\s*-\s*.*$/, (m) => (/natural|online/i.test(m) ? "" : m)).replace(/\s*\(Natural\)/i, ""), lang: v.lang, score, label, local: v.localService };
}

let rawVoices: SpeechSynthesisVoice[] = [];
function voicesFor(lang: Lang): VoiceInfo[] {
  return rawVoices.map((v) => rank(v, lang)).filter((v): v is VoiceInfo => !!v).sort((a, b) => b.score - a.score);
}

/* ------------------------------ state store ------------------------------ */

let state: SpeechState = { supported: !!synth, status: "idle", index: 0, total: 0, text: "", rate: saved.rate, voiceUri: null, voices: [], lang: "en" };
const listeners = new Set<() => void>();
const set = (patch: Partial<SpeechState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

function refreshVoices() {
  if (!synth) return;
  rawVoices = synth.getVoices();
  const voices = voicesFor(state.lang);
  const want = saved.voices[state.lang];
  const voiceUri = voices.find((v) => v.uri === want)?.uri ?? voices[0]?.uri ?? null;
  set({ voices, voiceUri });
}
if (synth) {
  refreshVoices();
  synth.addEventListener?.("voiceschanged", refreshVoices);
  // some browsers fill the list late and never fire the event
  setTimeout(refreshVoices, 400);
  setTimeout(refreshVoices, 1500);
}

/* ------------------------------ text from the page ------------------------------ */

const LATEX: [RegExp, string][] = [
  [/\\left|\\right|\\,|\;|\\!|\\quad|\\qquad/g, " "],
  [/\\times|\\cdot/g, " times "],
  [/\\div/g, " divided by "],
  [/\\pm/g, " plus or minus "],
  [/\\leq?|\\le\b/g, " is less than or equal to "],
  [/\\geq?|\\ge\b/g, " is greater than or equal to "],
  [/\\neq|\\ne\b/g, " is not equal to "],
  [/\\approx/g, " is approximately "],
  [/\\infty/g, " infinity "],
  [/\\therefore/g, " therefore "],
  [/\\angle/g, " angle "],
  [/\\triangle/g, " triangle "],
  [/\\parallel/g, " is parallel to "],
  [/\\perp/g, " is perpendicular to "],
  [/\\sin/g, " sine "],
  [/\\cos/g, " cosine "],
  [/\\tan/g, " tangent "],
  [/\\log/g, " log "],
  [/\\ln/g, " natural log "],
  [/\\%/g, " percent "],
  [/\\(theta|alpha|beta|gamma|delta|sigma|lambda|mu|pi|omega|phi|rho|epsilon)/gi, " $1 "],
  [/\\(?:text|mathrm|textbf|mathbf|mathit)\{([^{}]*)\}/g, " $1 "],
  [/\\circ/g, " degrees "],
  [/\^\{?\\circ\}?/g, " degrees "],
  [/\\[a-zA-Z]+/g, " "],
];

/** Turns simple LaTeX into words, so formulas are read as a teacher would say them. */
export function latexToSpeech(src: string): string {
  let s = src;
  for (let i = 0; i < 6; i++) {
    s = s
      .replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, " $1 over $2 ")
      .replace(/\\sqrt\[3\]\{([^{}]*)\}/g, " the cube root of $1 ")
      .replace(/\\sqrt\{([^{}]*)\}/g, " the square root of $1 ")
      .replace(/\^\{2\}|\^2/g, " squared ")
      .replace(/\^\{3\}|\^3/g, " cubed ")
      .replace(/\^\{([^{}]*)\}/g, " to the power $1 ")
      .replace(/\^(\w)/g, " to the power $1 ")
      .replace(/_\{([^{}]*)\}/g, " sub $1 ")
      .replace(/_(\w)/g, " sub $1 ");
  }
  for (const [re, to] of LATEX) s = s.replace(re, to);
  return s
    .replace(/=/g, " equals ")
    .replace(/\+/g, " plus ")
    .replace(/(?<=\w|\))\s*-\s*(?=\w|\()/g, " minus ")
    .replace(/(?<![\w)])-(?=[\w(])/g, " negative ")
    .replace(/</g, " is less than ")
    .replace(/>/g, " is greater than ")
    .replace(/[{}\\$]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const BLOCK = new Set(["P", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "TD", "TH", "DD", "DT", "FIGCAPTION", "DIV", "SUMMARY", "ASIDE", "SECTION", "ARTICLE", "UL", "OL", "TABLE", "TR", "DETAILS"]);
const SKIP = "script,style,svg,button,input,select,textarea,nav,[aria-hidden='true'],[data-no-speak],.katex-html,.sr-only";

function spoken(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll(".katex").forEach((k) => {
    const tex = k.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? "";
    k.replaceWith(document.createTextNode(` ${latexToSpeech(tex)} `));
  });
  clone.querySelectorAll(SKIP).forEach((n) => n.remove());
  return (clone.textContent ?? "").replace(/\s+/g, " ").trim();
}

export type Block = { el: Element; text: string };

/** The readable blocks of the current page, in order. Lessons read the title and the lesson body. */
export function collectBlocks(root: ParentNode = document): Block[] {
  const prose = root.querySelector(".prose-lesson");
  const roots: Element[] = prose ? [root.querySelector("article h1") ?? prose, prose].filter((x, i, a) => a.indexOf(x) === i) : [root.querySelector("main") ?? document.body];
  const out: Block[] = [];
  const visit = (el: Element) => {
    if (el.matches(SKIP)) return;
    const blockKids = Array.from(el.children).filter((c) => BLOCK.has(c.tagName) || c.querySelector(Array.from(BLOCK).join(",").toLowerCase()));
    if (!BLOCK.has(el.tagName) || blockKids.length === 0) {
      const text = spoken(el);
      if (/[\p{L}\p{N}]/u.test(text)) out.push({ el, text });
      return;
    }
    // a block that holds other blocks: read any loose text directly inside it, then the children
    Array.from(el.childNodes).forEach((n) => {
      if (n.nodeType === 1) visit(n as Element);
      else if (n.nodeType === 3 && /[\p{L}\p{N}]{2}/u.test(n.textContent ?? "")) {
        out.push({ el, text: (n.textContent ?? "").replace(/\s+/g, " ").trim() });
      }
    });
  };
  roots.forEach((r) => (r === prose ? Array.from(r.children).forEach(visit) : visit(r)));
  return out;
}

/** Splits text into pieces short enough that no browser stops part-way, at sentence ends where possible. */
export function chunk(text: string, max = 220): string[] {
  const sentences = text.match(/[^.!?;:]+[.!?;:]*\s*/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + s).length > max && cur) {
      out.push(cur.trim());
      cur = "";
    }
    if (s.length > max) {
      const words = s.split(/\s+/);
      let w = "";
      for (const word of words) {
        if ((w + " " + word).length > max && w) {
          out.push(w.trim());
          w = "";
        }
        w += " " + word;
      }
      cur += w;
    } else cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/* ------------------------------ player ------------------------------ */

let blocks: Block[] = [];
let chunks: string[] = [];
let chunkAt = 0;
let token = 0;
let active: Element | null = null;

function mark(el: Element | null) {
  active?.classList.remove("tts-active");
  active = el;
  if (el) {
    el.classList.add("tts-active");
    const r = el.getBoundingClientRect();
    if (r.top < 90 || r.bottom > window.innerHeight - 150) {
      el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }
}

function utter(text: string, onEnd: () => void, onError: () => void, t: number): SpeechSynthesisUtterance {
  const u = new SpeechSynthesisUtterance(text);
  const voice = rawVoices.find((v) => v.voiceURI === state.voiceUri);
  if (voice) {
    u.voice = voice;
    u.lang = voice.lang;
  } else u.lang = state.lang === "af" ? "af-ZA" : "en-ZA";
  u.rate = state.rate;
  u.pitch = 1;
  u.onend = () => t === token && onEnd();
  u.onerror = (e) => t === token && e.error !== "interrupted" && e.error !== "canceled" && onError();
  return u;
}

function playBlock(i: number, from = 0) {
  if (!synth) return;
  if (i >= blocks.length) return stop();
  const t = ++token;
  synth.cancel();
  chunks = chunk(blocks[i].text);
  chunkAt = from;
  mark(blocks[i].el);
  set({ status: "playing", index: i, text: blocks[i].text });
  const next = () => {
    if (t !== token) return;
    if (chunkAt >= chunks.length) return playBlock(i + 1);
    const piece = chunks[chunkAt];
    // a tiny gap after headings and between blocks sounds more natural than none; the engine adds its own pauses at full stops
    synth!.speak(utter(piece, () => { chunkAt++; next(); }, () => { chunkAt++; next(); }, t));
  };
  next();
}

export const speech = {
  /** Starts reading the current page from the first block (or from the block containing `from`). */
  start(lang: Lang, from?: Element | null) {
    if (!synth) return;
    const voices = voicesFor(lang);
    const want = saved.voices[lang];
    set({ lang, voices, voiceUri: voices.find((v) => v.uri === want)?.uri ?? voices[0]?.uri ?? null });
    blocks = collectBlocks();
    set({ total: blocks.length });
    if (!blocks.length) return;
    const at = from ? Math.max(0, blocks.findIndex((b) => b.el === from || b.el.contains(from))) : 0;
    playBlock(at);
  },
  pause() {
    if (state.status !== "playing" || !synth) return;
    token++; // stale events from the cancelled piece are ignored
    synth.cancel();
    set({ status: "paused" });
  },
  resume() {
    if (state.status !== "paused" || !synth) return;
    playBlock(state.index, Math.min(chunkAt, Math.max(0, chunks.length - 1)));
  },
  toggle(lang: Lang) {
    if (state.status === "playing") speech.pause();
    else if (state.status === "paused") speech.resume();
    else speech.start(lang);
  },
  skip(delta: number) {
    if (!synth || state.status === "idle") return;
    playBlock(Math.min(Math.max(state.index + delta, 0), blocks.length - 1));
  },
  stop() {
    stop();
  },
  setRate(rate: number) {
    saved.rate = rate;
    persist();
    set({ rate });
    if (state.status === "playing") playBlock(state.index, Math.max(0, chunkAt));
  },
  setVoice(uri: string) {
    saved.voices[state.lang] = uri;
    persist();
    set({ voiceUri: uri });
    if (state.status === "playing") playBlock(state.index, Math.max(0, chunkAt));
  },
  /** Speaks a short sample so a student can hear a voice before choosing it. */
  preview(uri: string) {
    if (!synth) return;
    const was = state.status;
    if (was !== "idle") speech.pause();
    token++;
    synth.cancel();
    const v = rawVoices.find((x) => x.voiceURI === uri);
    const u = new SpeechSynthesisUtterance(state.lang === "af" ? "Hallo, dit is hoe ek klink." : "Hello, this is how I sound when I read your notes.");
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    }
    u.rate = state.rate;
    synth.speak(u);
  },
};

function stop() {
  token++;
  synth?.cancel();
  mark(null);
  blocks = [];
  chunks = [];
  set({ status: "idle", index: 0, total: 0, text: "" });
}

export function useSpeech(): SpeechState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}
