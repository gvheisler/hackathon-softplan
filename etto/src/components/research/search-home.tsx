"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { SUGGESTIONS } from "@/lib/research/datasets";

export function SearchHome({ onSearch }: { onSearch: (query: string) => void }) {
  const [draft, setDraft] = useState("");

  return (
    <main className="dot-grid relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-16 sm:px-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_30%,rgb(255_205_7/0.22),transparent)]"
      />
      <div className="relative flex w-full max-w-[760px] animate-fade-up flex-col items-center gap-7">
        <div className="flex flex-col items-center gap-3 text-center">
          <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-balance sm:text-[40px]">
            Qual item você precisa precificar?
          </h1>
          <p className="max-w-[600px] text-base text-pretty text-muted-foreground sm:text-[17px]">
            Localizamos contratações similares no PNCP, calculamos a faixa de preço e preparamos a
            estimativa de valor do ETP.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) onSearch(draft.trim());
          }}
          className="flex w-full items-center gap-2 rounded-full border border-input bg-background p-2 pl-5 shadow-[0_12px_32px_-12px_rgb(11_31_58/0.18)] transition-[border-color,box-shadow] focus-within:border-foreground focus-within:ring-[3px] focus-within:ring-ring/10"
        >
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <label htmlFor="busca" className="sr-only">
            Descreva o item a ser contratado
          </label>
          <input
            id="busca"
            autoFocus
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ex.: notebook Core i7, 16 GB de RAM, SSD de 512 GB"
            className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground/70 sm:text-[17px]"
          />
          <Button
            type="submit"
            size="icon"
            className="size-12"
            aria-label="Pesquisar"
            disabled={!draft.trim()}
          >
            <ArrowRight className="size-5" />
          </Button>
        </form>

        <div className="flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((s) => (
            <Button
              key={s.label}
              variant="outline"
              size="sm"
              className="h-10 bg-background px-4 font-medium"
              onClick={() => onSearch(s.query)}
            >
              {s.label}
            </Button>
          ))}
        </div>

        <p className="text-center text-[13px] text-muted-foreground">
          Fonte: PNCP · contratações dos últimos 12 meses · Lei nº 14.133/2021, art. 23, §1º, II
        </p>
        <Link
          href={siteConfig.revisarHref}
          className="text-center text-sm font-semibold text-navy underline decoration-gold-500 decoration-2 underline-offset-4 hover:decoration-navy"
        >
          Já tem o preço de referência? Revise antes de publicar o edital
        </Link>
      </div>
    </main>
  );
}
