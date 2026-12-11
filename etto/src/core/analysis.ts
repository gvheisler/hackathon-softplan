import { mean, median, stdDev, tukeyFences } from "./stats.ts";
import type { ExclusionReason, PriceAnalysis, PriceSource } from "./types.ts";

export const MIN_PRECOS = 3;
/** Com poucas amostras, quartis não são confiáveis: a cerca só é aplicada a partir daqui. */
export const MIN_PARA_TUKEY = 4;

export interface AnalyzeOptions {
  /** Unidade de fornecimento esperada; itens em outra unidade são desconsiderados. */
  unidade?: string;
  /** Exclusões feitas pelo servidor, por id da fonte. */
  exclusoesServidor?: Record<string, string>;
  tukeyK?: number;
}

const norm = (u: string) => u.trim().toUpperCase();

/**
 * Aplica os critérios da pesquisa de preços e calcula o resumo.
 * Ordem: exclusões do servidor → unidade divergente → cerca de Tukey.
 * Toda exclusão é devolvida com o motivo, para compor o mapa de preços.
 */
export function analyzePrices(
  sources: readonly PriceSource[],
  options: AnalyzeOptions = {},
): PriceAnalysis {
  const { unidade, exclusoesServidor = {}, tukeyK = 1.5 } = options;
  const desconsiderados: PriceAnalysis["desconsiderados"] = [];
  const exclude = (fonte: PriceSource, motivo: ExclusionReason) =>
    desconsiderados.push({ fonte, motivo });

  let candidatos: PriceSource[] = [];
  for (const fonte of sources) {
    const justificativa = exclusoesServidor[fonte.id];
    if (justificativa) exclude(fonte, { tipo: "servidor", justificativa });
    else if (unidade && norm(fonte.unidade) !== norm(unidade))
      exclude(fonte, { tipo: "unidade", unidadeEsperada: unidade });
    else candidatos.push(fonte);
  }

  let limites: PriceAnalysis["limites"] = null;
  if (candidatos.length >= MIN_PARA_TUKEY) {
    limites = tukeyFences(
      candidatos.map((c) => c.valorUnitario),
      tukeyK,
    );
    const { inferior, superior } = limites;
    candidatos = candidatos.filter((fonte) => {
      const v = fonte.valorUnitario;
      if (v < inferior) exclude(fonte, { tipo: "destoante", lado: "abaixo" });
      else if (v > superior) exclude(fonte, { tipo: "destoante", lado: "acima" });
      else return true;
      return false;
    });
  }

  const validos = [...candidatos].sort((a, b) => a.valorUnitario - b.valorUnitario);
  const valores = validos.map((v) => v.valorUnitario);
  const n = valores.length;
  const media = n ? mean(valores) : 0;

  return {
    validos,
    desconsiderados,
    n,
    menor: n ? valores[0] : 0,
    maior: n ? valores[n - 1] : 0,
    mediana: n ? median(valores) : 0,
    media,
    coeficienteVariacao: n && media ? stdDev(valores) / media : 0,
    limites,
    atendeMinimo: n >= MIN_PRECOS,
  };
}
