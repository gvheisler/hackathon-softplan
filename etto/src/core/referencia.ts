import { MIN_PRECOS } from "./analysis.ts";
import { median, quantile, sortAsc } from "./stats.ts";
import type { PriceAnalysis } from "./types.ts";

/**
 * Classifica um preço de referência contra os preços válidos da pesquisa.
 * Mesma regra do agente Python (revisa-preco/busca.py, `avaliar`): fora dos
 * limites de Tukey (Q1 − 1,5·IQR, Q3 + 1,5·IQR) é alerta forte; entre o limite
 * e o quartil é "revisar"; entre Q1 e Q3 é coerente.
 */
export type StatusReferencia = "acima" | "abaixo" | "coerente" | "dados insuficientes";

export interface AvaliacaoReferencia {
  precoReferencia: number;
  n: number;
  status: StatusReferencia;
  nivel: "alerta_forte" | "revisar" | "ok" | null;
  mediana?: number;
  faixa?: [number, number];
  limitesIqr?: [number, number];
  diferencaMedianaPct?: number | null;
  mensagem: string;
}

const MENSAGENS: Record<string, string> = {
  "acima:alerta_forte":
    "Preço de referência acima do limite superior do IQR (Q3 + 1,5·IQR). Há risco de sobrepreço.",
  "acima:revisar":
    "Preço de referência acima do 3º quartil das compras similares. Vale revisar a justificativa.",
  "coerente:ok":
    "Preço de referência dentro da faixa entre o 1º e o 3º quartil das compras similares.",
  "abaixo:revisar":
    "Preço de referência abaixo do 1º quartil das compras similares. Vale conferir a especificação.",
  "abaixo:alerta_forte":
    "Preço de referência abaixo do limite inferior do IQR (Q1 − 1,5·IQR). Há risco de preço inexequível ou de licitação deserta.",
};

const r2 = (x: number) => Math.round(x * 100) / 100;

export function avaliarPrecoReferencia(preco: number, analise: PriceAnalysis): AvaliacaoReferencia {
  const valores = sortAsc(analise.validos.map((f) => f.valorUnitario));
  const n = valores.length;
  if (n < MIN_PRECOS) {
    return {
      precoReferencia: preco,
      n,
      status: "dados insuficientes",
      nivel: null,
      mensagem: `Só ${n} preço(s) válido(s); são necessários pelo menos ${MIN_PRECOS}. Não há dados suficientes para avaliar.`,
    };
  }
  const q1 = quantile(valores, 0.25);
  const q3 = quantile(valores, 0.75);
  const iqr = q3 - q1;
  const li = q1 - 1.5 * iqr;
  const ls = q3 + 1.5 * iqr;
  const med = median(valores);
  const [status, nivel]: [StatusReferencia, AvaliacaoReferencia["nivel"]] =
    preco > ls
      ? ["acima", "alerta_forte"]
      : preco > q3
        ? ["acima", "revisar"]
        : preco < li
          ? ["abaixo", "alerta_forte"]
          : preco < q1
            ? ["abaixo", "revisar"]
            : ["coerente", "ok"];
  return {
    precoReferencia: preco,
    n,
    status,
    nivel,
    mediana: r2(med),
    faixa: [r2(q1), r2(q3)],
    limitesIqr: [r2(Math.max(li, 0)), r2(ls)],
    diferencaMedianaPct: med > 0 ? Math.round(((preco - med) / med) * 1000) / 10 : null,
    mensagem: MENSAGENS[`${status}:${nivel}`],
  };
}
