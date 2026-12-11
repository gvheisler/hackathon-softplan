import { Check, LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

export function SearchProgress({
  query,
  phases,
  phase,
}: {
  query: string;
  phases: string[];
  phase: number;
}) {
  return (
    <main className="flex flex-1 justify-center overflow-y-auto px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex w-full max-w-[640px] flex-col gap-5">
        <div className="max-w-[85%] self-end rounded-3xl rounded-br-md bg-navy px-5 py-3 text-[15px] text-white">
          {query}
        </div>
        <div
          className="animate-fade-up rounded-3xl border border-border bg-background p-6"
          role="status"
          aria-live="polite"
        >
          <ol className="flex flex-col gap-4">
            {phases.map((label, i) => {
              const done = i < phase;
              const current = i === phase;
              return (
                <li
                  key={label}
                  className={cn(
                    "flex items-center gap-3 text-[15px]",
                    done || current ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      done && "bg-success text-white",
                      current && "bg-accent text-gold-700",
                      !done && !current && "bg-sand text-muted-foreground",
                    )}
                  >
                    {done ? (
                      <Check className="size-3.5" strokeWidth={3} />
                    ) : current ? (
                      <LoaderCircle className="size-4 animate-spin" strokeWidth={2.5} />
                    ) : (
                      i + 1
                    )}
                  </span>
                  {label}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </main>
  );
}
