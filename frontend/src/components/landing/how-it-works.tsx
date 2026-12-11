"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { stepDots, stepSources, steps } from "@/content/landing";

const STEP_MS = 5000;

const panelClass =
  "w-full max-w-[460px] animate-fade-down rounded-3xl border border-[#e4dfcc] bg-card p-5 shadow-[0_20px_40px_-20px_rgb(11_31_58/0.3)] sm:p-6";
const panelTitle = "text-[13px] font-bold tracking-[0.06em] text-muted-foreground uppercase";

export function HowItWorks() {
  const [active, setActive] = useState(0);
  const [cycle, setCycle] = useState(0);
  const autoplay = !usePrefersReducedMotion();

  useEffect(() => {
    if (!autoplay) return;
    const id = window.setTimeout(() => setActive((s) => (s + 1) % steps.length), STEP_MS);
    return () => window.clearTimeout(id);
  }, [active, cycle, autoplay]);

  const select = useCallback((i: number) => {
    setActive(i);
    setCycle((c) => c + 1);
  }, []);

  return (
    <section id="como-funciona" className="mx-auto max-w-[1160px] px-5 py-20 md:px-6 md:py-24">
      <div className="reveal flex flex-col gap-12 lg:flex-row lg:items-start">
        <div className="min-w-0 lg:flex-[1_1_360px]">
          <Badge>Como funciona</Badge>
          <h2 className="mt-3.5 mb-2.5 text-3xl leading-tight font-extrabold tracking-tight md:text-[38px]">
            Da descrição do item ao texto do ETP
          </h2>
          <p className="mb-6 text-base leading-relaxed text-muted-foreground">
            Selecione uma etapa para ver o detalhe. A demonstração avança automaticamente.
          </p>

          <ol className="flex flex-col gap-2">
            {steps.map((step, i) => {
              const on = i === active;
              return (
                <li key={step.title}>
                  <button
                    type="button"
                    onClick={() => select(i)}
                    aria-current={on ? "step" : undefined}
                    className={cn(
                      "flex w-full cursor-pointer flex-col gap-1.5 rounded-3xl border px-5 py-4 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30",
                      on ? "border-gold-600 bg-gold-50" : "border-border bg-card hover:bg-gold-50",
                    )}
                  >
                    <span
                      className={cn(
                        "flex items-center gap-3 text-[17px] font-bold",
                        on ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold",
                          on
                            ? "bg-primary text-primary-foreground"
                            : "bg-sand text-muted-foreground",
                        )}
                      >
                        {i + 1}
                      </span>
                      {step.title}
                    </span>
                    {on ? (
                      <>
                        <span className="pl-10 text-[15px] leading-normal text-foreground/75">
                          {step.description}
                        </span>
                        {autoplay ? (
                          <span className="ml-10 block h-[3px] overflow-hidden rounded-full bg-sand">
                            <span
                              key={`${active}-${cycle}`}
                              className="block h-full origin-left animate-progress rounded-full bg-gold-600"
                            />
                          </span>
                        ) : null}
                      </>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="min-w-0 lg:flex-[1.2_1_440px]">
          <div
            aria-live="polite"
            className="dot-grid relative flex h-[470px] items-center justify-center rounded-[32px] border border-border bg-gold-50 p-5 sm:p-7"
          >
            {active === 0 && (
              <div key="s0" className={panelClass}>
                <div className={panelTitle}>Qual item você precisa precificar?</div>
                <div className="mt-3 rounded-3xl border-[1.5px] border-foreground px-5 py-3.5 text-base leading-normal font-medium">
                  Notebook Core i7, 16 GB de RAM, SSD de 512 GB, para a Secretaria de Educação
                </div>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {["Região: Sul", "Últimos 12 meses", "Unidade: UN"].map((chip) => (
                    <Badge key={chip} variant="outline" size="lg" className="font-semibold">
                      {chip}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {active === 1 && (
              <div key="s1" className={panelClass}>
                <div className="flex items-center justify-between gap-2">
                  <span className={panelTitle}>Compras encontradas</span>
                  <Badge size="sm">PNCP</Badge>
                </div>
                <ul className="mt-3.5 flex flex-col gap-2">
                  {stepSources.map((src, i) => (
                    <li
                      key={src.orgao}
                      className="flex animate-fade-down items-center gap-2.5 rounded-full border border-border py-2 pr-4 pl-3"
                      style={{ animationDelay: `${50 + i * 150}ms` }}
                    >
                      <CircleCheck
                        className="size-[18px] shrink-0 text-success"
                        strokeWidth={2.4}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{src.orgao}</div>
                        <div className="truncate text-xs text-muted-foreground">{src.detalhe}</div>
                      </div>
                      <span className="text-[13px] font-bold text-link">PNCP ↗</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {active === 2 && (
              <div key="s2" className={panelClass}>
                <div className={panelTitle}>Análise crítica dos preços</div>
                <div className="relative mx-1.5 mt-6 mb-2 h-[90px] border-b-2 border-border">
                  <div className="absolute inset-y-0 left-[35%] w-0.5 bg-gold-700" />
                  <div className="absolute -top-1 left-[35%] translate-x-1.5 text-xs font-bold text-accent-foreground">
                    mediana
                  </div>
                  {stepDots.map(([left, top, out], i) => (
                    <span
                      key={i}
                      className={cn(
                        "absolute -ml-[7px] size-3.5 animate-fade-down rounded-full border-2",
                        out ? "border-destructive bg-card" : "border-card bg-link",
                      )}
                      style={{ left: `${left}%`, top, animationDelay: `${i * 120}ms` }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-3.5 text-[13px] text-foreground/75">
                  <span>
                    <span className="text-link">●</span> válido
                  </span>
                  <span>
                    <span className="text-destructive">○</span> desconsiderado, com justificativa
                  </span>
                </div>
                <div className="mt-3.5 rounded-2xl bg-secondary px-4 py-2.5 text-[13px] leading-normal text-foreground/75">
                  Critério: valores fora do intervalo Q1 − 1,5·IQR a Q3 + 1,5·IQR são
                  desconsiderados.
                </div>
              </div>
            )}

            {active === 3 && (
              <div key="s3" className={panelClass}>
                <div className={panelTitle}>Estimativa do valor da contratação</div>
                <p className="mt-3 text-sm leading-relaxed text-[#1f2937]">
                  Adota-se como valor estimado a mediana de <b>R$ 5.980,00</b> por unidade, apurada
                  a partir de cinco contratações similares registradas no PNCP nos últimos 12 meses{" "}
                  <span className="text-xs font-bold text-link">[1–5]</span>, conforme o art. 23,
                  §1º, II, da Lei nº 14.133/2021.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-[13px] font-bold">
                    Copiar texto
                  </span>
                  <span className="inline-flex h-9 items-center rounded-full border border-input px-4 text-[13px] font-bold">
                    Mapa de preços (.csv)
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
