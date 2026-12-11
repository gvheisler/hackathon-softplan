/** Funções estatísticas puras. Todas recebem números e não alteram a entrada. */

export function sortAsc(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

/**
 * Quantil com interpolação linear (método 7 de Hyndman & Fan),
 * o mesmo de QUARTIL.INC do Excel/LibreOffice: facilita a conferência manual.
 */
export function quantile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return Number.NaN;
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function median(values: readonly number[]): number {
  return quantile(sortAsc(values), 0.5);
}

export function mean(values: readonly number[]): number {
  if (!values.length) return Number.NaN;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Desvio-padrão populacional. */
export function stdDev(values: readonly number[]): number {
  if (!values.length) return Number.NaN;
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, v) => sum + (v - m) ** 2, 0) / values.length);
}

/** Cerca de Tukey: valores fora de [Q1 − k·IQR, Q3 + k·IQR] são destoantes. */
export function tukeyFences(values: readonly number[], k = 1.5) {
  const sorted = sortAsc(values);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  return { q1, q3, iqr, inferior: q1 - k * iqr, superior: q3 + k * iqr };
}
