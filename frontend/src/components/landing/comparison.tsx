import { Check, CircleX } from "lucide-react";

import { siteConfig } from "@/config/site";
import { comparison } from "@/content/landing";
import { SectionHeading } from "./section-heading";

export function Comparison() {
  return (
    <section className="border-y border-border bg-secondary">
      <div className="mx-auto max-w-[1160px] px-5 py-20 md:px-6">
        <SectionHeading
          title="Da busca manual à pesquisa fundamentada"
          description="A Lei nº 14.133/2021 admite contratações similares de outros órgãos como parâmetro de preço. A dificuldade está em localizá-las e compará-las com segurança."
          className="mb-11 max-w-[720px]"
        />

        <div className="mx-auto grid max-w-[960px] gap-5 md:grid-cols-2">
          <div className="reveal rounded-3xl border border-[#e5e7eb] bg-card p-7">
            <h3 className="text-sm font-bold tracking-[0.06em] text-muted-foreground uppercase">
              Hoje
            </h3>
            <ul className="mt-5 flex flex-col gap-3.5">
              {comparison.before.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-base leading-snug text-muted-foreground"
                >
                  <CircleX
                    className="mt-px size-5 shrink-0 text-[#9ca3af]"
                    strokeWidth={2}
                    aria-hidden
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="reveal rounded-3xl border-2 border-primary bg-gold-50 p-7 shadow-[0_24px_48px_-24px_rgb(166_124_0/0.45)]">
            <h3 className="text-sm font-extrabold tracking-[0.06em] text-accent-foreground uppercase">
              Com o PreçoCerto
            </h3>
            <ul className="mt-5 flex flex-col gap-3.5">
              {comparison.after.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-base leading-snug font-medium"
                >
                  <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-primary">
                    <Check className="size-[13px]" strokeWidth={3.4} aria-hidden />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="reveal mx-auto mt-5 flex max-w-[960px] flex-wrap items-baseline gap-x-5 gap-y-3 rounded-3xl bg-navy px-7 py-6 text-white">
          <span className="text-[28px] font-extrabold text-primary">
            {siteConfig.caseHighlight}
          </span>
          <span className="flex-[1_1_420px] text-base leading-normal text-[#e5e7eb]">
            {siteConfig.caseSummary}
          </span>
        </div>
      </div>
    </section>
  );
}
