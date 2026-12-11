import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";

export function Cta() {
  return (
    <section className="mx-auto max-w-[1160px] px-5 pb-18 md:px-6">
      <div className="reveal relative isolate flex flex-col items-center gap-4.5 overflow-hidden rounded-[40px] bg-navy px-6 py-16 text-center text-white">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(rgb(255_205_7/0.28)_1.2px,transparent_1.5px)] [mask-image:radial-gradient(60%_80%_at_50%_100%,#000,transparent)] bg-size-[22px_22px]"
        />
        <h2 className="max-w-[760px] text-3xl leading-tight font-extrabold tracking-tight md:text-[40px]">
          Faça uma pesquisa de preços agora
        </h2>
        <p className="max-w-[560px] text-[17px] leading-relaxed text-[#d1d5db]">
          Descreva um item e obtenha a faixa de preço, as fontes e o texto do ETP em uma única tela.
        </p>
        <Button asChild size="lg" className="mt-1 font-extrabold">
          <Link href={siteConfig.appHref}>
            Acessar o protótipo
            <ArrowRight className="size-[18px] transition-transform group-hover/button:translate-x-1" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
