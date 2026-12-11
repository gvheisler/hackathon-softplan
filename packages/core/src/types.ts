/** Um preço homologado encontrado em uma contratação registrada no PNCP. */
export interface PriceSource {
  /** Identificador estável da fonte (ex.: `cnpj/ano/sequencial/numeroItem`). */
  id: string;
  orgao: string;
  uf?: string;
  fornecedor?: string;
  descricao: string;
  unidade: string;
  /** Data de homologação, ISO 8601. */
  dataHomologacao: string;
  valorUnitario: number;
  /** Link para a contratação no PNCP. */
  url?: string;
}

export type ExclusionReason =
  | { tipo: "destoante"; lado: "acima" | "abaixo" }
  | { tipo: "unidade"; unidadeEsperada: string }
  | { tipo: "servidor"; justificativa: string };

export interface PriceAnalysis {
  /** Preços considerados no cálculo, em ordem crescente de valor. */
  validos: PriceSource[];
  desconsiderados: Array<{ fonte: PriceSource; motivo: ExclusionReason }>;
  n: number;
  menor: number;
  maior: number;
  mediana: number;
  media: number;
  /** Coeficiente de variação (desvio-padrão / média), entre 0 e 1. */
  coeficienteVariacao: number;
  /** Intervalo de Tukey usado para desconsiderar valores destoantes. */
  limites: { q1: number; q3: number; iqr: number; inferior: number; superior: number } | null;
  /** IN SEGES nº 65/2021: mínimo de três preços. */
  atendeMinimo: boolean;
}
