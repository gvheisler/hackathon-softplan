import type { ExclusionReason, PriceAnalysis, PriceSource } from "./types.ts";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

export const formatCurrency = (value: number) => brl.format(value);
export const formatPercent = (ratio: number) => pct.format(ratio);

/** "2026-10-14" → "14/10/2026" sem depender de fuso horário. */
export function formatDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function describeExclusion(motivo: ExclusionReason): string {
  switch (motivo.tipo) {
    case "destoante":
      return `Valor destoante, ${motivo.lado} do intervalo de Tukey`;
    case "unidade":
      return `Unidade de fornecimento divergente (esperada: ${motivo.unidadeEsperada})`;
    case "servidor":
      return motivo.justificativa;
  }
}

export interface EtpContext {
  item: string;
  /** Período considerado, em meses. */
  periodoMeses: number;
  abrangencia: string;
}

/**
 * Seção "Estimativa do valor da contratação" do ETP.
 * Todos os números vêm da análise: o texto é montado por template, nunca gerado.
 */
export function buildEtpEstimate(ctx: EtpContext, analysis: PriceAnalysis): string[] {
  const { n, menor, maior, mediana, coeficienteVariacao, desconsiderados, validos } = analysis;
  const paragraphs = [
    `A estimativa de preço para o item "${ctx.item}" foi elaborada com base em contratações similares realizadas pela Administração Pública nos ${ctx.periodoMeses} meses anteriores, com abrangência ${ctx.abrangencia}, conforme o art. 23, §1º, II, da Lei nº 14.133/2021 e a IN SEGES nº 65/2021, a partir de dados do Portal Nacional de Contratações Públicas (PNCP).`,
    `Foram considerados ${n} preços válidos, que variaram de ${formatCurrency(menor)} a ${formatCurrency(maior)} (coeficiente de variação de ${formatPercent(coeficienteVariacao)}).` +
      (desconsiderados.length
        ? ` Foram desconsiderados ${desconsiderados.length} valores, com as respectivas justificativas registradas no mapa de preços anexo; os valores destoantes foram identificados pelo critério de Tukey (fora do intervalo Q1 − 1,5 × IQR a Q3 + 1,5 × IQR).`
        : ""),
    `Adota-se a mediana, ${formatCurrency(mediana)} por unidade, como valor estimado, por ser menos sensível a valores extremos.`,
  ];
  if (!analysis.atendeMinimo) {
    paragraphs.push(
      "Atenção: a pesquisa reúne menos de três preços válidos. Recomenda-se complementá-la com outras fontes, conforme o art. 5º da IN SEGES nº 65/2021, ou justificar a excepcionalidade.",
    );
  }
  paragraphs.push(
    "Fontes:\n" +
      validos
        .map(
          (s, i) =>
            `${i + 1}. ${s.orgao}, homologado em ${formatDate(s.dataHomologacao)}, ${formatCurrency(s.valorUnitario)} (PNCP).`,
        )
        .join("\n"),
  );
  return paragraphs;
}

export interface PriceMapRow {
  fonte: PriceSource;
  situacao: "valido" | "desconsiderado";
  justificativa: string;
}

/** Linhas do mapa de preços: válidos primeiro, depois os desconsiderados com motivo. */
export function buildPriceMap(analysis: PriceAnalysis): PriceMapRow[] {
  return [
    ...analysis.validos.map((fonte) => ({
      fonte,
      situacao: "valido" as const,
      justificativa: "—",
    })),
    ...analysis.desconsiderados.map(({ fonte, motivo }) => ({
      fonte,
      situacao: "desconsiderado" as const,
      justificativa: describeExclusion(motivo),
    })),
  ];
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** CSV com separador ";" e vírgula decimal, que abre direto no Excel em pt-BR. */
export function priceMapToCsv(rows: PriceMapRow[]): string {
  const header = [
    "Órgão",
    "UF",
    "Fornecedor",
    "Descrição",
    "Unidade",
    "Homologação",
    "Valor unitário",
    "Situação",
    "Justificativa",
    "Link PNCP",
  ];
  const lines = rows.map(({ fonte, situacao, justificativa }) =>
    [
      fonte.orgao,
      fonte.uf ?? "",
      fonte.fornecedor ?? "",
      fonte.descricao,
      fonte.unidade,
      formatDate(fonte.dataHomologacao),
      fonte.valorUnitario.toFixed(2).replace(".", ","),
      situacao === "valido" ? "Válido" : "Desconsiderado",
      justificativa,
      fonte.url ?? "",
    ]
      .map(csvCell)
      .join(";"),
  );
  return [header.join(";"), ...lines].join("\n");
}
