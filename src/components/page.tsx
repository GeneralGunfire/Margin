import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { kicker } from "@/lib/styles";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that counts up to its value when it first appears. */
export function useCount(target: number, ms = 800) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (reduced()) return setV(target);
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** True shortly after mount, so bars can grow from zero. */
export function useReady(delay = 60) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return ready;
}

/** The one page header used by every page: small kicker, big title, one-line description, actions on the right. */
export function PageHead({ kicker: k, title, sub, children }: { kicker?: ReactNode; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        {k && <p className="text-xs text-muted-foreground">{k}</p>}
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** The one section title used on every page, with an optional link on the right. */
export function SectionHead({ title, to, link, children }: { title: ReactNode; to?: string; link?: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-lg font-semibold tracking-tight text-foreground">{title}</h2>
      {to && link ? <Link to={to} className="text-xs text-muted-foreground transition-colors hover:text-foreground">{link}</Link> : children}
    </div>
  );
}

/** Calm architectural surface module with generous padding and optional header link. */
export function Mod({ title, link, to, span = "", children, className }: { title: string; link?: string; to?: string; span?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-border/80 bg-card/45 p-5 sm:p-6", span, className)}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className={kicker}>{title}</h2>
        {link && to ? (
          <Link to={to} className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
            {link}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** Clean metric tile: quiet kicker, light display number, short note. */
export function Stat({ k, value, suffix = "", note, bad, to }: { k: string; value: number; suffix?: string; note?: string; bad?: boolean; to?: string }) {
  const n = useCount(value);
  const body = (
    <div className="rounded-2xl border border-border/75 bg-card/40 p-5 transition-colors hover:border-border">
      <dt className={kicker}>{k}</dt>
      <dd className={cn("mt-2 text-3xl font-light tabular-nums tracking-tight sm:text-4xl", bad && value > 0 && "text-destructive")}>
        {n}
        <span className="text-xl text-muted-foreground">{suffix}</span>
      </dd>
      {note ? <p className="mt-1.5 truncate text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
  return to ? (
    <Link to={to} className="block rounded-2xl transition-transform hover:-translate-y-0.5 motion-reduce:hover:translate-y-0">{body}</Link>
  ) : (
    <div>{body}</div>
  );
}

/** A calm empty state: icon, one line, one hint. */
export function Quiet({ icon, title, note, to, action }: { icon: ReactNode; title: string; note?: string; to?: string; action?: string }) {
  return (
    <div className="flex items-start gap-3 text-muted-foreground">
      <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center text-muted-foreground/80">{icon}</span>
      <div>
        <p className="text-sm font-medium text-foreground/85">{title}</p>
        {note && <p className="mt-0.5 text-xs leading-5">{note}</p>}
        {to && action && <Link to={to} className="mt-2 inline-block text-xs font-medium text-primary hover:underline">{action}</Link>}
      </div>
    </div>
  );
}

/** A thin progress bar that grows in. */
export function Meter({ pct, color = "var(--primary)", className }: { pct: number; color?: string; className?: string }) {
  const ready = useReady();
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-secondary", className)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: ready ? `${pct}%` : "0%", background: color }} />
    </div>
  );
}

/** A progress ring that draws itself in. Put text in the middle with children. */
export function Ring({ value, max, size = 112, stroke = 7, children }: { value: number; max: number; size?: number; stroke?: number; children?: ReactNode }) {
  const ready = useReady();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = Math.min(1, max > 0 ? value / max : 0);
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--secondary)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={ready ? c * (1 - frac) : c}
          className="transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** A compact metric tile: icon, label, big number, one-line note. Optionally a link. */
export function Tile({ icon, k, value, suffix, note, to, tone }: { icon: ReactNode; k: string; value: ReactNode; suffix?: string; note?: ReactNode; to?: string; tone?: "primary" | "warn" }) {
  const body = (
    <div className={cn("flex h-full flex-col gap-3 rounded-2xl border border-border bg-card/40 p-4 transition-colors", to && "hover:border-foreground/25 hover:bg-secondary/30")}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{k}</span>
        <span aria-hidden="true" className={cn("grid size-8 place-items-center rounded-lg bg-secondary text-muted-foreground", tone === "primary" && "bg-primary/15 text-primary", tone === "warn" && "bg-amber-500/15 text-amber-500")}>{icon}</span>
      </div>
      <p className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">
        {value}
        {suffix && <span className="ml-1 text-base font-normal text-muted-foreground">{suffix}</span>}
      </p>
      {note && <p className="truncate text-xs text-muted-foreground">{note}</p>}
    </div>
  );
  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
}

/** Vertical bars that grow in. The last bar is the current period and is drawn in the accent colour. */
export function Bars({ data, height = 120 }: { data: { label: string; n: number }[]; height?: number }) {
  const ready = useReady();
  const max = Math.max(1, ...data.map((d) => d.n));
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }} role="img" aria-label={`Lessons finished per week: ${data.map((d) => `${d.label} ${d.n}`).join(", ")}`}>
        {data.map((d, i) => (
          <div key={d.label + i} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`Week of ${d.label}: ${d.n}`}>
            <div
              className={cn("w-full rounded-t-md transition-[height] duration-700 ease-out motion-reduce:transition-none", i === data.length - 1 ? "bg-primary" : "bg-primary/35 group-hover:bg-primary/60")}
              style={{ height: ready ? `${d.n === 0 ? 3 : Math.max(8, (d.n / max) * 100)}%` : "0%", opacity: d.n === 0 ? 0.35 : 1 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 text-[10px] text-muted-foreground">
        {data.map((d, i) => (
          <span key={d.label + i} className="min-w-0 flex-1 truncate text-center">{i % 2 === (data.length - 1) % 2 ? d.label : ""}</span>
        ))}
      </div>
    </div>
  );
}

/** A small calendar-style heatmap of days (Monday first). */
export function Heat({ cells, weeks }: { cells: { key: string; n: number; future: boolean; today: boolean; title: string }[]; weeks: number }) {
  return (
    <div className="grid grid-flow-col gap-1.5" style={{ gridTemplateRows: "repeat(7, minmax(0, 1fr))", gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }} role="img" aria-label="Study activity for the last weeks">
      {cells.map((c) => (
        <span
          key={c.key}
          title={c.future ? "" : `${c.title}: ${c.n} ${c.n === 1 ? "lesson" : "lessons"}`}
          className={cn("aspect-square rounded-[5px]", c.future ? "bg-transparent" : c.n === 0 ? "bg-secondary" : "bg-primary", c.today && "ring-2 ring-foreground/60 ring-offset-1 ring-offset-background")}
          style={c.n > 0 ? { opacity: Math.min(1, 0.4 + c.n * 0.2) } : undefined}
        />
      ))}
    </div>
  );
}

/** A small pill label. */
export function Badge({ children, tone = "muted", className }: { children: ReactNode; tone?: "muted" | "primary" | "warn"; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium", tone === "primary" ? "border-primary/40 bg-primary/10 text-primary" : tone === "warn" ? "border-amber-500/40 bg-amber-500/10 text-amber-500" : "border-border text-muted-foreground", className)}>
      {children}
    </span>
  );
}
