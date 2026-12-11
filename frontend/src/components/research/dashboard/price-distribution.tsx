import { formatCurrency, type PriceAnalysis, type PriceSource } from "@/core";
import type { SourceStatus } from "@/lib/research/status";
import { cn } from "@/lib/utils";

const compact = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const tick = (v: number) => (v >= 100 ? compact.format(v) : formatCurrency(v));

interface Props {
  fontes: PriceSource[];
  analysis: PriceAnalysis;
  status: Map<string, SourceStatus>;
}

export function PriceDistribution({ fontes, analysis, status }: Props) {
  // Itens em unidade divergente não são comparáveis: ficam fora do gráfico (seguem na tabela).
  const comparable = fontes.filter((f) => status.get(f.id)?.kind !== "unidade");
  const plotted = comparable.length ? comparable : fontes;
  const values = plotted.map((f) => f.valorUnitario);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.06 || hi * 0.1;
  const min = Math.max(0, lo - pad);
  const max = hi + pad;
  const pos = (v: number) =>
    `${(((Math.min(Math.max(v, min), max) - min) / (max - min)) * 100).toFixed(2)}%`;
  const limites = analysis.limites;

  return (
    <section className="rounded-3xl border border-border bg-background p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold">Distribuição dos preços unitários</h2>
        <ul className="flex flex-wrap gap-4 text-[13px] text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-link" />
            válido
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-destructive" />
            desconsiderado
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#94a3b8]" />
            excluído
          </li>
          {limites ? (
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-full bg-gold-100 ring-1 ring-gold-300" />
              faixa aceita
            </li>
          ) : null}
        </ul>
      </div>

      <div
        className="relative mx-2 mt-8 h-[88px] border-b-2 border-border"
        role="img"
        aria-label={`Distribuição de ${plotted.length} preços; mediana de ${formatCurrency(analysis.mediana)}`}
      >
        {limites ? (
          <div
            className="absolute inset-y-0 rounded-xl bg-gold-50 ring-1 ring-gold-300/70 ring-inset"
            style={{ left: pos(limites.inferior), right: `calc(100% - ${pos(limites.superior)})` }}
          />
        ) : null}
        {analysis.n ? (
          <>
            <div
              className="absolute inset-y-0 w-0.5 bg-gold-700"
              style={{ left: pos(analysis.mediana) }}
            />
            <div
              className="absolute -top-6 translate-x-1.5 text-xs font-bold whitespace-nowrap text-accent-foreground"
              style={{ left: pos(analysis.mediana) }}
            >
              mediana {formatCurrency(analysis.mediana)}
            </div>
          </>
        ) : null}
        {plotted.map((f, i) => {
          const s = status.get(f.id);
          const kind = s?.kind ?? "valido";
          return (
            <span
              key={f.id}
              title={`${f.orgao}: ${formatCurrency(f.valorUnitario)}`}
              className={cn(
                "absolute size-3.5 -translate-x-1/2 rounded-full border-2 transition-[left] duration-300",
                kind === "valido" && "border-background bg-link",
                kind === "destoante" && "border-destructive bg-background",
                (kind === "unidade" || kind === "servidor") && "border-background bg-[#94a3b8]",
              )}
              style={{ left: pos(f.valorUnitario), top: 18 + (i % 4) * 14 }}
            />
          );
        })}
      </div>
      <div className="mt-2 flex justify-between px-2 text-xs text-muted-foreground tabular-nums">
        <span>{tick(min)}</span>
        <span>{tick((min + max) / 2)}</span>
        <span>{tick(max)}</span>
      </div>
    </section>
  );
}
