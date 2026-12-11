import { formatCurrency, formatPercent, type PriceAnalysis } from "@/core";
import { cn } from "@/lib/utils";

export function KpiGrid({ analysis }: { analysis: PriceAnalysis }) {
  const empty = analysis.n === 0;
  const money = (v: number) => (empty ? "—" : formatCurrency(v));
  const items = [
    { label: "Preços válidos", value: String(analysis.n) },
    { label: "Menor valor", value: money(analysis.menor) },
    { label: "Mediana · valor estimado", value: money(analysis.mediana), highlight: true },
    { label: "Média", value: money(analysis.media) },
    { label: "Maior valor", value: money(analysis.maior) },
    {
      label: "Coeficiente de variação",
      value: empty ? "—" : formatPercent(analysis.coeficienteVariacao),
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "rounded-3xl border px-5 py-4",
            item.highlight ? "border-gold-300 bg-accent" : "border-border bg-background",
          )}
        >
          <dt
            className={cn(
              "text-[13px]",
              item.highlight ? "font-bold text-accent-foreground" : "text-muted-foreground",
            )}
          >
            {item.label}
          </dt>
          <dd className="mt-1 text-xl font-extrabold whitespace-nowrap tabular-nums">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
