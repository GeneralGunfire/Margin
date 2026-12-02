import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/** The Margin wordmark: text only, set in Outfit. */
export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("font-display text-[1.6rem] font-semibold leading-none tracking-tight text-foreground", className)}>Margin</span>;
}

/** The same icon as the browser tab: a white "m" (Outfit, drawn as a shape) on a dark rounded square. */
export function WordmarkShort({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={cn("size-9 shrink-0", className)}>
      <rect width="40" height="40" rx="10" fill="#171717" />
      <rect x="0.5" y="0.5" width="39" height="39" rx="9.5" fill="none" stroke="#fff" strokeOpacity="0.1" />
      <path fill="#fff" d="M3.00 31.0V9.44H8.87V31.0ZM17.06 31.0V18.28Q17.06 16.39 15.89 15.34Q14.72 14.29 12.99 14.29Q11.81 14.29 10.88 14.77Q9.95 15.24 9.41 16.13Q8.87 17.02 8.87 18.28L6.59 17.16Q6.59 14.65 7.68 12.83Q8.78 11.01 10.66 10.00Q12.53 9.0 14.87 9.0Q17.14 9.0 18.96 10.00Q20.79 11.00 21.86 12.82Q22.93 14.63 22.93 17.15V31.0ZM31.12 31.0V18.28Q31.12 16.39 29.95 15.34Q28.77 14.29 27.05 14.29Q25.90 14.29 24.95 14.77Q24.01 15.24 23.47 16.13Q22.93 17.02 22.93 18.28L19.57 17.48Q19.74 14.87 20.95 12.98Q22.16 11.09 24.13 10.04Q26.10 9.0 28.51 9.0Q30.91 9.0 32.82 10.01Q34.73 11.03 35.86 12.89Q36.99 14.75 36.99 17.36V31.0Z" />
    </svg>
  );
}

export default function Logo({ to = "/dashboard", className }: { to?: string; className?: string }) {
  return (
    <Link to={to} aria-label="Margin" className={cn("inline-flex items-center", className)}>
      <WordmarkShort className="mr-2.5" />
      <Wordmark />
    </Link>
  );
}
