import { ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { formatCurrency, formatDate, type PriceSource } from "@/core";
import { statusLabel, statusVariant, type SourceStatus } from "@/lib/research/status";
import { cn } from "@/lib/utils";
import { ItemDescription } from "./item-description";

interface Props {
  fontes: PriceSource[];
  status: Map<string, SourceStatus>;
  onToggle: (id: string, include: boolean) => void;
}

const th =
  "px-3 py-3 text-left text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase";

export function SourcesTable({ fontes, status, onToggle }: Props) {
  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4 sm:px-6">
        <h2 className="text-base font-bold">Contratações encontradas no PNCP</h2>
        <p className="text-[13px] text-muted-foreground">
          Desmarque um preço para excluí-lo. A justificativa é registrada no mapa de preços.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-sm">
          <thead className="bg-[#fbfaf6]">
            <tr>
              <th className={cn(th, "w-12 pl-5 sm:pl-6")}>
                <span className="sr-only">Incluir</span>
              </th>
              <th className={th}>Órgão</th>
              <th className={th}>Item</th>
              <th className={th}>Un.</th>
              <th className={th}>Homologação</th>
              <th className={cn(th, "text-right")}>Valor unitário</th>
              <th className={th}>Situação</th>
              <th className={cn(th, "pr-5 sm:pr-6")}>Fonte</th>
            </tr>
          </thead>
          <tbody>
            {fontes.map((f) => {
              const s = status.get(f.id) ?? { kind: "valido" as const };
              const active = s.kind === "valido";
              const toggleable = s.kind === "valido" || s.kind === "servidor";
              return (
                <tr
                  key={f.id}
                  className={cn(
                    "border-t border-sand transition-colors",
                    !active && "text-muted-foreground",
                    s.kind === "destoante" && "bg-[#fffbfa]",
                  )}
                >
                  <td className="py-3 pr-3 pl-5 sm:pl-6">
                    <Checkbox
                      checked={active}
                      disabled={!toggleable}
                      onCheckedChange={(v) => onToggle(f.id, v === true)}
                      aria-label={`Incluir o preço de ${f.orgao}`}
                    />
                  </td>
                  <td className="px-3 py-3">
                    <div
                      className={cn("font-semibold whitespace-nowrap", active && "text-foreground")}
                    >
                      {f.orgao} · {f.uf}
                    </div>
                    <div className="text-xs text-muted-foreground">{f.fornecedor}</div>
                  </td>
                  <td className="max-w-[280px] min-w-[200px] px-3 py-3">
                    <ItemDescription texto={f.descricao} />
                  </td>
                  <td className="px-3 py-3">{f.unidade}</td>
                  <td className="px-3 py-3 tabular-nums">{formatDate(f.dataHomologacao)}</td>
                  <td
                    className={cn(
                      "px-3 py-3 text-right font-bold whitespace-nowrap tabular-nums",
                      active && "text-foreground",
                      s.kind === "destoante" && "line-through",
                    )}
                  >
                    {formatCurrency(f.valorUnitario)}
                  </td>
                  <td className="px-3 py-3">
                    <Badge
                      size="sm"
                      variant={statusVariant(s)}
                      title={s.kind === "servidor" ? s.justificativa : undefined}
                    >
                      {statusLabel(s)}
                    </Badge>
                  </td>
                  <td className="py-3 pr-5 pl-3 sm:pr-6">
                    {f.url ? (
                      <a
                        href={f.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold whitespace-nowrap text-link hover:underline"
                      >
                        PNCP <ExternalLink className="size-3.5" />
                      </a>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
