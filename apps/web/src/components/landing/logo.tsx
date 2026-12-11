import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 30" aria-hidden className={cn("size-[30px] shrink-0", className)}>
      <rect width="30" height="30" rx="10" fill="var(--navy)" />
      <path
        d="M8 19.5l4.5-5.5 3.5 3.5 6-8"
        fill="none"
        stroke="var(--gold-500)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-xl font-extrabold tracking-tight">PreçoCerto</span>
    </span>
  );
}
