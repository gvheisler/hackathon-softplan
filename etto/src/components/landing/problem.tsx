import { casoReal, problema } from "@/content/landing";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function Problem() {
  const maior = Math.max(...casoReal.barras.map((b) => b.valor));

  return (
    <>
      <section id="problema" className="bg-navy text-white">
        <div className="mx-auto max-w-[1160px] px-5 py-20 md:px-6">
          <div className="reveal">
            <p className="text-[13px] font-extrabold tracking-[0.08em] text-primary uppercase">
              {problema.eyebrow}
            </p>
            <h2 className="mt-3 text-3xl leading-tight font-extrabold tracking-tight text-balance md:text-[38px]">
              {problema.titulo}
            </h2>
          </div>

          <div className="reveal mt-8 flex flex-col gap-4 md:flex-row md:items-center md:gap-10">
            <span className="text-[64px] leading-none font-extrabold tracking-[-0.03em] whitespace-nowrap text-primary md:text-[96px]">
              {problema.destaque}
            </span>
            <p className="max-w-[420px] text-lg leading-snug text-[#e5e7eb] md:text-xl">
              {problema.destaqueTexto}
            </p>
          </div>

          <div className="reveal mt-12 grid gap-8 md:grid-cols-3 md:gap-6">
            {problema.pontos.map((p) => (
              <div key={p.titulo} className="border-t-2 border-primary pt-4">
                <h3 className="text-lg font-bold">{p.titulo}</h3>
                <p className="mt-2 text-base leading-relaxed text-[#cbd5e1]">{p.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-5 py-20 md:px-6">
        <div className="reveal">
          <p className="text-[13px] font-extrabold tracking-[0.08em] text-accent-foreground uppercase">
            {casoReal.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl leading-tight font-extrabold tracking-tight md:text-[38px]">
            {casoReal.titulo}
          </h2>
          <p className="mt-2 text-base text-muted-foreground md:text-[17px]">{casoReal.spec}</p>
        </div>

        <ul className="reveal mt-9 flex flex-col gap-5">
          {casoReal.barras.map((b) => (
            <li key={b.rotulo}>
              <div className="text-sm text-muted-foreground">{b.rotulo}</div>
              <div className="mt-1.5 flex items-center gap-4">
                <div className="h-6 flex-1 overflow-hidden rounded-md bg-[#dde3ea]">
                  <div
                    className={
                      b.destaque
                        ? "h-full rounded-md bg-gold-600"
                        : "h-full rounded-md bg-[#8b9bb0]"
                    }
                    style={{ width: `${(b.valor / maior) * 100}%` }}
                  />
                </div>
                <span className="w-[120px] shrink-0 text-right text-lg font-bold tabular-nums">
                  {brl.format(b.valor)}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <div className="reveal mt-10 flex flex-col gap-3 border-t border-border pt-8 md:flex-row md:items-center md:gap-10">
          <span className="text-[56px] leading-none font-extrabold tracking-[-0.03em] whitespace-nowrap text-gold-700 md:text-[80px]">
            {casoReal.diferenca}
          </span>
          <p className="max-w-[520px] text-lg leading-snug text-muted-foreground">
            {casoReal.diferencaTexto}
          </p>
        </div>

        <div className="reveal mt-10 flex flex-col gap-3 rounded-3xl bg-secondary px-7 py-7 md:flex-row md:items-center md:gap-10">
          <span className="text-[56px] leading-none font-extrabold tracking-[-0.03em] text-navy md:text-[72px]">
            {casoReal.municipios}
          </span>
          <p className="max-w-[640px] text-lg leading-snug text-foreground/75">
            {casoReal.municipiosTexto}
          </p>
        </div>
      </section>
    </>
  );
}
