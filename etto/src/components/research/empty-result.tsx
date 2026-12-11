import { SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SUGGESTIONS } from "@/lib/research/datasets";

export function EmptyResult({
  query,
  onSearch,
}: {
  query: string;
  onSearch: (query: string) => void;
}) {
  return (
    <main className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-16 sm:px-6">
      <div className="flex w-full max-w-[560px] animate-fade-up flex-col items-center gap-4 rounded-3xl border border-border bg-background p-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-gold-700">
          <SearchX className="size-6" />
        </span>
        <h1 className="text-xl font-extrabold">Nenhuma contratação equivalente encontrada</h1>
        <p className="text-[15px] text-muted-foreground">
          Não há dados de demonstração para <strong className="text-foreground">“{query}”</strong>.
          Neste protótipo, experimente um dos itens abaixo.
        </p>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((s) => (
            <Button
              key={s.label}
              variant="outline"
              size="sm"
              className="h-10 px-4 font-medium"
              onClick={() => onSearch(s.query)}
            >
              {s.label}
            </Button>
          ))}
        </div>
      </div>
    </main>
  );
}
