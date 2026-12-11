import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { heroChecks } from "@/content/landing";
import { HeroDemo } from "./hero-demo";

export function Hero() {
  return (
    <section id="topo" className="relative isolate overflow-hidden">
      <div
        aria-hidden
        className="dot-grid absolute inset-0 -z-10 [mask-image:radial-gradient(70%_60%_at_50%_0%,#000_30%,transparent_78%)]"
      />
      <div
        aria-hidden
        className="absolute top-[-260px] left-1/2 -z-20 h-[620px] w-[1100px] -translate-x-1/2 animate-glow bg-[radial-gradient(closest-side,rgb(255_205_7/0.32),transparent)]"
      />

      <div className="mx-auto flex max-w-[1160px] flex-col items-center gap-5 px-5 pt-16 text-center md:px-6 md:pt-20">
        <Badge size="lg" className="animate-fade-up">
          <span className="size-[7px] animate-soft-pulse rounded-full bg-gold-700" />
          Dados do Portal Nacional de Contratações Públicas
        </Badge>

        <h1
          className="max-w-[1040px] animate-fade-up text-[40px] leading-[1.08] font-extrabold tracking-[-0.035em] text-balance sm:text-5xl md:text-[58px]"
          style={{ animationDelay: "80ms" }}
        >
          Pesquisa de preços para o ETP,
          <br className="hidden sm:block" /> com{" "}
          <span className="relative whitespace-nowrap">
            fontes oficiais
            <svg
              viewBox="0 0 400 20"
              preserveAspectRatio="none"
              aria-hidden
              className="absolute -bottom-2 left-[-2%] -z-10 h-4 w-[104%]"
            >
              <path
                d="M4 13 C 110 3, 260 3, 396 11"
                fill="none"
                stroke="var(--gold-500)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray="420"
                className="animate-draw"
              />
            </svg>
          </span>
          .
        </h1>

        <p
          className="max-w-[680px] animate-fade-up text-[17px] leading-relaxed text-pretty text-foreground/75 md:text-[19px]"
          style={{ animationDelay: "160ms" }}
        >
          Informe o item a ser contratado. O PreçoCerto reúne contratações similares de outros
          órgãos públicos, calcula a estimativa com critério documentado e prepara a seção de
          estimativa de valor do ETP, com todas as fontes citadas.
        </p>

        <div
          className="flex animate-fade-up flex-wrap justify-center gap-3"
          style={{ animationDelay: "240ms" }}
        >
          <Button asChild size="lg">
            <Link href={siteConfig.appHref}>
              Iniciar uma pesquisa
              <ArrowRight className="size-[18px] transition-transform group-hover/button:translate-x-1" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="#como-funciona">Como funciona</a>
          </Button>
        </div>

        <ul
          className="flex animate-fade-up flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-foreground/75"
          style={{ animationDelay: "320ms" }}
        >
          {heroChecks.map((item) => (
            <li key={item} className="inline-flex items-center gap-1.5">
              <Check className="size-4 text-gold-700" strokeWidth={3} aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="mx-auto max-w-[1160px] px-5 pt-12 pb-20 md:px-6 md:pb-24">
        <div className="mx-auto max-w-[880px] animate-fade-up" style={{ animationDelay: "400ms" }}>
          <HeroDemo />
          <p className="mt-4 text-center text-[13px] text-muted-foreground">
            Demonstração com valores ilustrativos.
          </p>
        </div>
      </div>
    </section>
  );
}
