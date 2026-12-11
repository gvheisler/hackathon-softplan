import type { PriceAnalysis } from "@/core";

export type SourceStatus =
  | { kind: "valido" }
  | { kind: "destoante"; lado: "acima" | "abaixo" }
  | { kind: "unidade"; unidadeEsperada: string }
  | { kind: "servidor"; justificativa: string };

/** Situação de cada fonte na análise atual, por id. */
export function statusById(analysis: PriceAnalysis): Map<string, SourceStatus> {
  const map = new Map<string, SourceStatus>();
  for (const s of analysis.validos) map.set(s.id, { kind: "valido" });
  for (const { fonte, motivo } of analysis.desconsiderados) {
    map.set(
      fonte.id,
      motivo.tipo === "destoante"
        ? { kind: "destoante", lado: motivo.lado }
        : motivo.tipo === "unidade"
          ? { kind: "unidade", unidadeEsperada: motivo.unidadeEsperada }
          : { kind: "servidor", justificativa: motivo.justificativa },
    );
  }
  return map;
}

export const statusLabel = (s: SourceStatus) =>
  s.kind === "valido"
    ? "Válido"
    : s.kind === "destoante"
      ? `Desconsiderado · ${s.lado}`
      : s.kind === "unidade"
        ? "Unidade divergente"
        : "Excluído pelo servidor";

export const statusVariant = (s: SourceStatus) =>
  s.kind === "valido" ? "success" : s.kind === "destoante" ? "destructive" : "neutral";
