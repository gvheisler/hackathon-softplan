"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { cn, formatBRL } from "@/lib/utils";
import { demoQuery, demoRows } from "@/content/landing";
import { LogoMark } from "./logo";

/** Linha do tempo da demonstração, em ticks de 100 ms. */
const TICK_MS = 100;
const LOOP = 130;
const SEARCH_AT = 34;
const FIRST_ROW_AT = 46;
const ROW_GAP = 3;
const FLAG_AT = 68;
const DONE_AT = 74;
/** Estado exibido quando o usuário prefere menos movimento. */
const STATIC_FRAME = 100;

const SKELETON_WIDTHS = ["62%", "54%", "66%", "58%", "50%", "60%"];

function median(sorted: number[]) {
  const n = sorted.length;
  if (!n) return 0;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

function useDemoClock() {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [tick, setT] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion) return;

    let timer: number | undefined;
    const start = () => {
      if (timer === undefined) {
        timer = window.setInterval(() => setT((v) => (v + 1) % LOOP), TICK_MS);
      }
    };
    const stop = () => {
      window.clearInterval(timer);
      timer = undefined;
    };

    // Só anima enquanto a demonstração está visível.
    const observer = new IntersectionObserver(([entry]) =>
      entry.isIntersecting ? start() : stop(),
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      stop();
    };
  }, [reducedMotion]);

  return { ref, t: reducedMotion ? STATIC_FRAME : tick };
}

export function HeroDemo() {
  const { ref, t } = useDemoClock();

  const typedLength = Math.max(0, Math.min(demoQuery.length, Math.floor((t - 4) * 1.6)));
  const typed = demoQuery.slice(0, typedLength);
  const done = t >= DONE_AT;
  const searching = t >= SEARCH_AT && !done;
  const flagged = t >= FLAG_AT;
  const isShown = (i: number) => t >= FIRST_ROW_AT + i * ROW_GAP;

  const values = demoRows
    .filter((row, i) => isShown(i) && !(row.destoante && flagged))
    .map((row) => row.valor)
    .sort((a, b) => a - b);
  const n = values.length;

  const status = done
    ? { label: "Pesquisa concluída", variant: "success" as const }
    : searching
      ? {
          label: t < FIRST_ROW_AT ? "Consultando o PNCP" : "Conferindo equivalência",
          variant: "default" as const,
        }
      : { label: "Aguardando descrição", variant: "neutral" as const };

  const kpis = [
    { label: "Preços válidos", value: n ? String(n) : "—" },
    { label: "Menor valor", value: n ? formatBRL(values[0]) : "—" },
    {
      label: "Mediana · valor estimado",
      value: n ? formatBRL(median(values)) : "—",
      highlight: true,
    },
    { label: "Maior valor", value: n ? formatBRL(values[n - 1]) : "—" },
  ];

  return (
    <div
      ref={ref}
      role="img"
      aria-label={`Demonstração: pesquisa de preços para "${demoQuery}". Seis contratações encontradas no PNCP, uma desconsiderada por ser destoante. Mediana de R$ 5.980,00.`}
      className="overflow-hidden rounded-[28px] border border-[#e4dfcc] bg-card text-left shadow-[0_32px_64px_-32px_rgb(11_31_58/0.3),0_2px_6px_rgb(11_31_58/0.06)]"
    >
      <div aria-hidden>
        {/* Barra superior */}
        <div className="flex h-14 items-center justify-between gap-3 border-b border-border px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <LogoMark className="size-[22px]" />
            <span className="truncate text-sm text-muted-foreground">
              <span className="hidden sm:inline">
                Pesquisas <span className="text-input">/</span>{" "}
              </span>
              <span className="font-semibold text-foreground">Nova pesquisa</span>
              <span className="hidden font-semibold text-foreground sm:inline"> de preços</span>
            </span>
          </div>
          <Badge variant={status.variant} size="sm" className="gap-2">
            <span
              className={cn(
                "size-[7px] rounded-full bg-current",
                searching && "animate-soft-pulse",
              )}
            />
            {status.label}
          </Badge>
        </div>

        <div className="flex flex-col gap-4 p-4 sm:p-5">
          {/* Campo de busca */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-12 min-w-0 flex-[1_1_420px] items-center gap-2.5 rounded-full border border-foreground px-4">
              <Search className="size-[17px] shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                {typed}
                <span
                  className={cn(
                    "ml-px inline-block h-[17px] w-0.5 bg-foreground align-[-3px]",
                    t < SEARCH_AT && t % 6 < 3 ? "opacity-100" : "opacity-0",
                  )}
                />
                {typedLength === 0 ? (
                  <span className="text-[#9ca3af]">Descreva o item a ser contratado</span>
                ) : null}
              </span>
            </div>
            <Badge variant="outline" size="lg" className="font-semibold">
              Brasil
            </Badge>
            <Badge variant="outline" size="lg" className="font-semibold">
              Últimos 12 meses
            </Badge>
          </div>

          {/* Tabela */}
          <div className="overflow-hidden rounded-2xl border border-border">
            <div className="grid h-9 grid-cols-[minmax(0,1fr)_96px_108px] items-center gap-2 border-b border-border bg-[#fbfaf6] px-4 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase sm:grid-cols-[minmax(0,1fr)_112px_128px_128px] sm:gap-3">
              <span>Órgão</span>
              <span className="hidden sm:block">Homologação</span>
              <span className="text-right">Valor unitário</span>
              <span>Situação</span>
            </div>
            {demoRows.map((row, i) => {
              const shown = isShown(i);
              const out = Boolean(row.destoante && flagged);
              return (
                <div
                  key={row.orgao}
                  className={cn(
                    "grid h-[42px] grid-cols-[minmax(0,1fr)_96px_108px] items-center gap-2 px-4 transition-colors duration-500 sm:grid-cols-[minmax(0,1fr)_112px_128px_128px] sm:gap-3",
                    i > 0 && "border-t border-sand",
                    out ? "bg-[#fffbfa]" : "bg-card",
                  )}
                >
                  {shown ? (
                    <>
                      <span className="animate-fade-down truncate text-sm font-semibold">
                        {row.orgao}
                      </span>
                      <span className="hidden animate-fade-down text-[13px] text-muted-foreground tabular-nums sm:block">
                        {row.data}
                      </span>
                      <span
                        className={cn(
                          "animate-fade-down text-right text-sm font-bold whitespace-nowrap tabular-nums",
                          out && "text-[#9ca3af] line-through",
                        )}
                      >
                        {formatBRL(row.valor)}
                      </span>
                      <Badge
                        size="sm"
                        variant={out ? "destructive" : "success"}
                        className="animate-fade-down justify-self-start"
                      >
                        {out ? "Desconsiderado" : "Válido"}
                      </Badge>
                    </>
                  ) : (
                    <>
                      {[SKELETON_WIDTHS[i], "72px", "88px", "64px"].map((width, k) => (
                        <span
                          key={k}
                          className={cn(
                            "rounded-full bg-sand",
                            k === 3 ? "h-[18px]" : "h-2.5",
                            k === 1 && "hidden sm:block",
                            k === 2 && "justify-self-end",
                            searching && "animate-skeleton",
                          )}
                          style={{ width, animationDelay: `${i * 100}ms` }}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Resumo */}
          <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-border sm:grid-cols-4">
            {kpis.map((kpi, i) => (
              <div
                key={kpi.label}
                className={cn(
                  "px-4 py-3",
                  i % 2 === 1 && "border-l",
                  i >= 2 && "border-t sm:border-t-0",
                  i === 2 && "sm:border-l",
                  kpi.highlight ? "border-gold-300 bg-accent" : "border-border",
                )}
              >
                <div
                  className={cn(
                    "text-xs",
                    kpi.highlight
                      ? "font-bold text-accent-foreground"
                      : "font-semibold text-muted-foreground",
                  )}
                >
                  {kpi.label}
                </div>
                <div className="mt-0.5 text-lg font-extrabold whitespace-nowrap tabular-nums sm:text-xl">
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
            <span>
              Critério: mediana dos preços válidos; desconsiderados os valores fora de Q1 − 1,5·IQR
              a Q3 + 1,5·IQR.
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 font-bold whitespace-nowrap text-success transition-opacity duration-500",
                done && n >= 3 ? "opacity-100" : "opacity-0",
              )}
            >
              <Check className="size-3.5" strokeWidth={3.2} />
              Mínimo de 3 preços atendido
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
