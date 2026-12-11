import { BookOpen, FileText, ShieldCheck, SquareCheckBig, type LucideIcon } from "lucide-react";

import { legalBasis } from "@/content/landing";
import { SectionHeading } from "./section-heading";

const icons: Record<(typeof legalBasis)[number]["icon"], LucideIcon> = {
  book: BookOpen,
  check: SquareCheckBig,
  shield: ShieldCheck,
  file: FileText,
};

export function LegalBasis() {
  return (
    <section id="base-legal" className="border-y border-border bg-secondary">
      <div className="mx-auto max-w-[1160px] px-5 py-20 md:px-6">
        <SectionHeading
          title="Feito para atender à legislação"
          description="Cada pesquisa registra a fonte, o critério e as exclusões, para facilitar a análise da Procuradoria e dos órgãos de controle."
          className="mb-10 max-w-[720px]"
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {legalBasis.map((item) => {
            const Icon = icons[item.icon];
            return (
              <article
                key={item.title}
                className="group reveal rounded-3xl border border-[#e5e7eb] bg-card p-6 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:border-gold-600 hover:shadow-[0_18px_36px_-14px_rgb(11_31_58/0.25)]"
              >
                <span className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-[22px]" strokeWidth={2} aria-hidden />
                </span>
                <h3 className="mt-4 mb-1.5 text-lg font-bold">{item.title}</h3>
                <p className="text-[15px] leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
