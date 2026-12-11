"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ExternalLink,
  MapPin,
  X,
} from "lucide-react";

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

type Ordem = "padrao" | "asc" | "desc";
type FiltroSituacao = "todos" | "validos" | "regra" | "servidor";

const SITUACOES: Array<{ id: FiltroSituacao; label: string }> = [
  { id: "todos", label: "Todos" },
  { id: "validos", label: "Válidos" },
  { id: "regra", label: "Desconsiderados" },
  { id: "servidor", label: "Excluídos pelo servidor" },
];

function casaSituacao(s: SourceStatus, f: FiltroSituacao) {
  if (f === "todos") return true;
  if (f === "validos") return s.kind === "valido";
  if (f === "servidor") return s.kind === "servidor";
  return s.kind === "destoante" || s.kind === "unidade";
}

const selectWrap =
  "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 transition-colors hover:bg-accent has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/30";
const selectClass =
  "cursor-pointer appearance-none bg-transparent [field-sizing:content] text-[13px] font-semibold text-foreground outline-none";

const th =
  "px-3 py-3 text-left text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase";

export function SourcesTable({ fontes, status, onToggle }: Props) {
  const [ordem, setOrdem] = useState<Ordem>("padrao");
  const [uf, setUf] = useState("");
  const [situacao, setSituacao] = useState<FiltroSituacao>("todos");

  const statusDe = (id: string): SourceStatus => status.get(id) ?? { kind: "valido" };

  const ufs = useMemo(() => {
    const cont = new Map<string, number>();
    for (const f of fontes) if (f.uf) cont.set(f.uf, (cont.get(f.uf) ?? 0) + 1);
    return [...cont.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [fontes]);

  const contagem = useMemo(() => {
    const c: Record<FiltroSituacao, number> = { todos: 0, validos: 0, regra: 0, servidor: 0 };
    for (const f of fontes) {
      if (uf && f.uf !== uf) continue;
      const s = status.get(f.id) ?? { kind: "valido" as const };
      for (const { id } of SITUACOES) if (casaSituacao(s, id)) c[id] += 1;
    }
    return c;
  }, [fontes, status, uf]);

  const visiveis = useMemo(() => {
    const lista = fontes.filter(
      (f) => (!uf || f.uf === uf) && casaSituacao(status.get(f.id) ?? { kind: "valido" }, situacao),
    );
    if (ordem === "padrao") return lista;
    const sinal = ordem === "asc" ? 1 : -1;
    return [...lista].sort((a, b) => sinal * (a.valorUnitario - b.valorUnitario));
  }, [fontes, status, uf, situacao, ordem]);

  const filtrado = uf !== "" || situacao !== "todos" || ordem !== "padrao";
  const limpar = () => {
    setOrdem("padrao");
    setUf("");
    setSituacao("todos");
  };
  const alternarOrdem = () =>
    setOrdem((o) => (o === "asc" ? "desc" : o === "desc" ? "padrao" : "asc"));
  const IconeOrdem = ordem === "asc" ? ArrowUp : ordem === "desc" ? ArrowDown : ArrowUpDown;

  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4 sm:px-6">
        <h2 className="text-base font-bold">Contratações encontradas no PNCP</h2>
        <p className="text-[13px] text-muted-foreground">
          Desmarque um preço para excluí-lo. A justificativa é registrada no mapa de preços.
        </p>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-border px-5 sm:px-6">
        <div role="tablist" aria-label="Filtrar por situação" className="-mb-px flex gap-5">
          {SITUACOES.filter(({ id }) => id === "todos" || contagem[id] > 0 || situacao === id).map(
            ({ id, label }) => {
              const on = situacao === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setSituacao(id)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 border-b-2 py-3 text-[13px] font-semibold whitespace-nowrap transition-colors",
                    on
                      ? "border-gold-600 text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    {contagem[id]}
                  </span>
                </button>
              );
            },
          )}
        </div>

        <div className="flex items-center gap-1 py-2">
          {filtrado ? (
            <span
              className="mr-1 text-xs text-muted-foreground tabular-nums"
              title="Os filtros só mudam a visualização; o cálculo continua usando todos os preços válidos."
            >
              {visiveis.length} de {fontes.length}
            </span>
          ) : null}
          <label className={selectWrap}>
            <MapPin className="size-3.5 text-muted-foreground" aria-hidden />
            <select
              aria-label="Filtrar por estado"
              value={uf}
              onChange={(e) => setUf(e.target.value)}
              className={selectClass}
            >
              <option value="">Todos os estados</option>
              {ufs.map(([sigla, n]) => (
                <option key={sigla} value={sigla}>
                  {sigla} ({n})
                </option>
              ))}
            </select>
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
          </label>
          <label className={selectWrap}>
            <ArrowUpDown className="size-3.5 text-muted-foreground" aria-hidden />
            <select
              aria-label="Ordenar"
              value={ordem}
              onChange={(e) => setOrdem(e.target.value as Ordem)}
              className={selectClass}
            >
              <option value="padrao">Mais recentes</option>
              <option value="asc">Menor valor</option>
              <option value="desc">Maior valor</option>
            </select>
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
          </label>
          {filtrado ? (
            <button
              type="button"
              onClick={limpar}
              aria-label="Limpar filtros"
              title="Limpar filtros"
              className="ml-0.5 flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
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
              <th
                className={cn(th, "text-right")}
                aria-sort={ordem === "asc" ? "ascending" : ordem === "desc" ? "descending" : "none"}
              >
                <button
                  type="button"
                  onClick={alternarOrdem}
                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap uppercase hover:text-foreground"
                >
                  Valor unitário
                  <IconeOrdem className="size-3.5" aria-hidden />
                </button>
              </th>
              <th className={th}>Situação</th>
              <th className={cn(th, "pr-5 sm:pr-6")}>Fonte</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-10 text-center text-muted-foreground">
                  Nenhum preço com esses filtros.{" "}
                  <button
                    type="button"
                    onClick={limpar}
                    className="cursor-pointer font-semibold text-link hover:underline"
                  >
                    Limpar filtros
                  </button>
                </td>
              </tr>
            ) : null}
            {visiveis.map((f) => {
              const s = statusDe(f.id);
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
