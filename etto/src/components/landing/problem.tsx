import { Bot, Hourglass, Scale, type LucideIcon } from "lucide-react";

import { problema } from "@/content/landing";
import { SectionHeading } from "./section-heading";

const icons: Record<(typeof problema.pontos)[number]["icon"], LucideIcon> = {
  regra: Scale,
  processo: Hourglass,
  atalho: Bot,
};

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function Problem() {
  const { caso } = problema;
  const maior = Math.max(...caso.barras.map((b) => b.valor));

  return (
    <section id="problema" className="mx-auto max-w-[1160px] px-5 py-20 md:px-6 md:py-24">
      <SectionHeading
        eyebrow={problema.eyebrow}
        title={problema.titulo}
        description={problema.descricao}
        className="mb-11 max-w-[760px]"
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr]">
        <ul className="reveal flex flex-col gap-3">
          {problema.pontos.map((p) => {
            const Icon = icons[p.icon];
            return (
              <li
                key={p.titulo}
                className="flex gap-4 rounded-3xl border border-[#e5e7eb] bg-card p-5 sm:p-6"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <Icon className="size-[22px]" strokeWidth={2} aria-hidden />
                </span>
                <div>
                  <h3 className="text-lg font-bold">{p.titulo}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">
                    {p.texto}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>

        <article className="reveal flex flex-col rounded-3xl border border-[#e4dfcc] bg-card p-6 shadow-[0_20px_40px_-20px_rgb(11_31_58/0.3)] sm:p-7">
          <div className="text-[13px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
            O caso real
          </div>
          <h3 className="mt-1.5 text-2xl font-extrabold tracking-tight">{caso.titulo}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{caso.spec}</p>

          <ul className="mt-6 flex flex-col gap-4">
            {caso.barras.map((b) => (
              <li key={b.rotulo}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-foreground/75">{b.rotulo}</span>
                  <span className="shrink-0 font-bold tabular-nums">{brl.format(b.valor)}</span>
                </div>
                <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-sand">
                  <div
                    className={
                      b.destaque
                        ? "h-full rounded-full bg-gold-600"
                        : "h-full rounded-full bg-navy/45"
                    }
                    style={{ width: `${(b.valor / maior) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-auto pt-6">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl bg-gold-50 px-5 py-4">
              <span className="text-[28px] font-extrabold tracking-tight text-gold-700">
                {caso.diferenca}
              </span>
              <span className="text-[15px] leading-snug text-foreground/75">
                {caso.diferencaTexto}
              </span>
            </div>
          </div>
        </article>
      </div>

      <div className="reveal mt-5 grid gap-3 sm:grid-cols-3">
        {problema.numeros.map((n) => (
          <div key={n.valor} className="rounded-3xl bg-secondary px-6 py-6">
            <p className="text-[30px] leading-none font-extrabold tracking-tight">{n.valor}</p>
            <p className="mt-2 text-[15px] leading-snug text-muted-foreground">{n.texto}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
