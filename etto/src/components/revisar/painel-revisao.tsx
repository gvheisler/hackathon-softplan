import { AlertTriangle, CheckCircle2, ExternalLink, Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/core";
import type {
  AmostraRevisao,
  AvaliacaoRevisao,
  DashboardRevisao,
  EstatisticasRevisao,
} from "@/lib/revisar/types";
import { cn } from "@/lib/utils";

/** Painel da revisão: tudo vem do `dashboard` do agente Python, sem recalcular. */

const money = (v: number | undefined | null) => (typeof v === "number" ? formatCurrency(v) : "—");
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, signDisplay: "exceptZero" });

const ESCOPO: Record<"SC" | "nacional", string> = {
  SC: "Santa Catarina",
  nacional: "Brasil (SC teve menos de 3 compras similares)",
};

function tom(av: AvaliacaoRevisao | null) {
  if (!av)
    return {
      classe: "border-border bg-background",
      Icone: Info,
      rotulo: "Sem preço de referência",
    };
  if (av.status === "dados insuficientes")
    return { classe: "border-border bg-sand", Icone: Info, rotulo: "Dados insuficientes" };
  if (av.status === "coerente")
    return { classe: "border-success/30 bg-success-soft", Icone: CheckCircle2, rotulo: "Coerente" };
  if (av.nivel === "alerta_forte")
    return {
      classe: "border-destructive/30 bg-destructive-soft",
      Icone: AlertTriangle,
      rotulo: av.status === "acima" ? "Acima: risco de sobrepreço" : "Abaixo: risco de inexequível",
    };
  return {
    classe: "border-gold-300 bg-accent",
    Icone: AlertTriangle,
    rotulo: av.status === "acima" ? "Acima da faixa" : "Abaixo da faixa",
  };
}

function Avaliacao({ dashboard }: { dashboard: DashboardRevisao }) {
  const av = dashboard.avaliacao;
  const { classe, Icone, rotulo } = tom(av);
  return (
    <section className={cn("flex flex-col gap-3 rounded-3xl border px-6 py-5", classe)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Icone className="size-5 shrink-0" aria-hidden />
          <h2 className="text-lg font-extrabold">{rotulo}</h2>
        </div>
        {dashboard.escopo ? (
          <Badge variant="navy">Escopo: {dashboard.escopo === "SC" ? "SC" : "nacional"}</Badge>
        ) : null}
      </div>
      {av ? (
        <>
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <div>
              <span className="text-[13px] text-muted-foreground">Preço de referência </span>
              <span className="text-2xl font-extrabold tabular-nums">
                {money(av.preco_referencia)}
              </span>
            </div>
            {typeof av.diferenca_mediana_pct === "number" ? (
              <div className="text-sm font-semibold">
                {pct.format(av.diferenca_mediana_pct)}% em relação à mediana
              </div>
            ) : null}
          </div>
          <p className="text-[14.5px] leading-relaxed">{av.mensagem}</p>
        </>
      ) : (
        <p className="text-[14.5px] leading-relaxed text-muted-foreground">
          Informe o preço de referência para classificar o valor contra a faixa das compras
          similares.
        </p>
      )}
      {dashboard.escopo ? (
        <p className="text-[13px] text-muted-foreground">
          Compras similares de: {ESCOPO[dashboard.escopo]}
        </p>
      ) : null}
    </section>
  );
}

function Indicadores({ est }: { est: EstatisticasRevisao }) {
  const vazio = est.n === 0;
  const itens = [
    { rotulo: "Amostras similares", valor: String(est.n) },
    { rotulo: "Mediana", valor: vazio ? "—" : money(est.mediana), destaque: true },
    {
      rotulo: "Faixa Q1 a Q3",
      valor: vazio ? "—" : `${money(est.q1)} a ${money(est.q3)}`,
    },
    {
      rotulo: "Limites do IQR",
      valor: vazio ? "—" : `${money(est.limite_inferior)} a ${money(est.limite_superior)}`,
    },
    { rotulo: "Menor valor", valor: vazio ? "—" : money(est.minimo) },
    { rotulo: "Maior valor", valor: vazio ? "—" : money(est.maximo) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {itens.map((item) => (
        <div
          key={item.rotulo}
          className={cn(
            "rounded-3xl border px-5 py-4",
            item.destaque ? "border-gold-300 bg-accent" : "border-border bg-background",
          )}
        >
          <dt
            className={cn(
              "text-[13px]",
              item.destaque ? "font-bold text-accent-foreground" : "text-muted-foreground",
            )}
          >
            {item.rotulo}
          </dt>
          <dd className="mt-1 text-base font-extrabold tabular-nums sm:text-lg">{item.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

function foraDoIqr(a: AmostraRevisao, est: EstatisticasRevisao | null) {
  return est?.outliers.find((o) => o.link === a.link && o.valor_unitario === a.valor_unitario);
}

function Amostras({
  amostras,
  est,
}: {
  amostras: AmostraRevisao[];
  est: EstatisticasRevisao | null;
}) {
  if (!amostras.length) return null;
  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-background">
      <div className="border-b border-border px-6 py-4">
        <h2 className="text-lg font-bold">Compras similares (PNCP)</h2>
        <p className="text-[13px] text-muted-foreground">
          Preços homologados de notebooks, em ordem de similaridade com o item.
        </p>
      </div>
      <ul className="divide-y divide-border">
        {amostras.map((a, i) => {
          const outlier = foraDoIqr(a, est);
          return (
            <li key={`${a.link}-${i}`} className="flex flex-col gap-1.5 px-6 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="font-semibold">
                  {a.orgao ?? "Órgão não informado"}
                  {a.municipio || a.uf ? (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {[a.municipio, a.uf].filter(Boolean).join("/")}
                    </span>
                  ) : null}
                </span>
                <span className="text-lg font-extrabold tabular-nums">
                  {money(a.valor_unitario)}
                </span>
              </div>
              {a.descricao ? (
                <p className="line-clamp-2 text-[13.5px] text-muted-foreground" title={a.descricao}>
                  {a.descricao}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                {a.data_resultado ? (
                  <span className="text-muted-foreground">
                    Homologada em {formatDate(a.data_resultado)}
                  </span>
                ) : null}
                {outlier ? (
                  <Badge variant="destructive" size="sm">
                    Fora do IQR ({outlier.tipo})
                  </Badge>
                ) : null}
                {a.link ? (
                  <a
                    href={a.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 font-semibold text-navy underline decoration-gold-500 decoration-2 underline-offset-2"
                  >
                    Ver no PNCP
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PainelRevisao({ dashboard, item }: { dashboard: DashboardRevisao; item: string }) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">
          Revisão do preço de referência
        </div>
        <h1 className="mt-1 text-2xl leading-tight font-extrabold tracking-tight text-balance sm:text-[28px]">
          {item}
        </h1>
      </div>
      <Avaliacao dashboard={dashboard} />
      {dashboard.estatisticas ? <Indicadores est={dashboard.estatisticas} /> : null}
      <Amostras amostras={dashboard.amostras} est={dashboard.estatisticas} />
      {dashboard.estatisticas?.metodo_quartil ? (
        <p className="text-[12.5px] text-muted-foreground">
          Quartis: {dashboard.estatisticas.metodo_quartil}. Lei 14.133/2021, art. 23; IN SEGES/ME
          65/2021, art. 5.
        </p>
      ) : null}
    </div>
  );
}
