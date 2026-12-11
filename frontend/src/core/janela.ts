/**
 * IN SEGES nº 65/2021, art. 5º, II: contratações similares feitas pela Administração
 * no período de até 1 (um) ano anterior à data da pesquisa de preços.
 */
export const JANELA_MESES = 12;

export type SituacaoData = "ok" | "antiga" | "futura" | "invalida";

/** Data ISO (YYYY-MM-DD) do corte da janela, contado a partir de `hoje`. */
export function inicioDaJanela(hoje: Date, meses = JANELA_MESES): string {
  const d = new Date(
    Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - meses, hoje.getUTCDate()),
  );
  return d.toISOString().slice(0, 10);
}

/**
 * Classifica a data do resultado em relação à janela.
 * Data depois de hoje é erro de cadastro no PNCP (ex.: homologação lançada como futura): não entra.
 */
export function situacaoData(
  dataIso: string | null | undefined,
  hoje: Date,
  meses = JANELA_MESES,
): SituacaoData {
  if (!dataIso || !/^\d{4}-\d{2}-\d{2}/.test(dataIso)) return "invalida";
  const dia = dataIso.slice(0, 10);
  if (dia > hoje.toISOString().slice(0, 10)) return "futura";
  if (dia < inicioDaJanela(hoje, meses)) return "antiga";
  return "ok";
}
