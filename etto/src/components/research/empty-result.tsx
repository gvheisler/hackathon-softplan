import { SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SUGGESTIONS } from "@/lib/research/datasets";

/** Sugestões com especificação, montadas a partir do tipo de equipamento que a pessoa digitou. */
function sugestoesPara(query: string) {
  const q = query.toLowerCase();
  const tipo = /all.?in.?one/.test(q)
    ? "all-in-one"
    : /chromebook/.test(q)
      ? "chromebook"
      : /notebook|laptop|port[aá]til/.test(q)
        ? "notebook"
        : /computador|desktop|micro/.test(q)
          ? "computador"
          : null;
  if (!tipo) return SUGGESTIONS.map((s) => ({ label: s.label, query: s.query }));
  return ["i3 8gb ssd 256", "i5 16gb ssd 512", "i7 16gb ssd 512"].map((spec) => ({
    label: `${tipo} ${spec}`,
    query: `${tipo} ${spec}`,
  }));
}

export function EmptyResult({
  query,
  mensagem,
  onSearch,
}: {
  query: string;
  /** Quando a consulta veio incompleta (ex.: só "notebook"), explica o que falta. */
  mensagem?: string | null;
  onSearch: (query: string) => void;
}) {
  const sugestoes = sugestoesPara(query);
  return (
    <main className="flex flex-1 items-center justify-center overflow-y-auto px-4 py-16 sm:px-6">
      <div className="flex w-full max-w-[560px] animate-fade-up flex-col items-center gap-4 rounded-3xl border border-border bg-background p-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-gold-700">
          <SearchX className="size-6" />
        </span>
        <h1 className="text-xl font-extrabold">
          {mensagem ? "Faltou detalhar o item" : "Nenhuma contratação equivalente encontrada"}
        </h1>
        <p className="text-[15px] text-muted-foreground">
          {mensagem ? (
            <>
              Para comparar preços de forma justa (art. 23 da Lei 14.133), preciso de ao menos uma
              característica de <strong className="text-foreground">“{query}”</strong>: processador,
              memória ou armazenamento.
            </>
          ) : (
            <>
              Não achei contratações dos últimos 12 meses no PNCP equivalentes a{" "}
              <strong className="text-foreground">“{query}”</strong>. Tente uma especificação mais
              comum, como as abaixo.
            </>
          )}
        </p>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          {sugestoes.map((s) => (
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
