import assert from "node:assert/strict";
import test from "node:test";

import { analyzePrices } from "./analysis.ts";
import { avaliarPrecoReferencia } from "./referencia.ts";
import type { PriceSource } from "./types.ts";

const fonte = (id: string, valor: number): PriceSource => ({
  id,
  orgao: `Órgão ${id}`,
  descricao: "notebook i5 16gb",
  unidade: "UN",
  dataHomologacao: "2026-10-01",
  valorUnitario: valor,
});

const analise = analyzePrices(
  [4000, 4200, 4400, 4600, 4800, 5000].map((v, i) => fonte(String(i), v)),
  { unidade: "UN" },
);

test("preço dentro de Q1–Q3 é coerente", () => {
  const a = avaliarPrecoReferencia(4500, analise);
  assert.equal(a.status, "coerente");
  assert.equal(a.nivel, "ok");
  assert.equal(a.mediana, 4500);
  assert.deepEqual(a.faixa, [4250, 4750]);
  assert.equal(a.diferencaMedianaPct, 0);
});

test("acima de Q3 é revisar; acima do limite do IQR é alerta forte", () => {
  assert.deepEqual(
    [avaliarPrecoReferencia(4900, analise).nivel, avaliarPrecoReferencia(6767.71, analise).nivel],
    ["revisar", "alerta_forte"],
  );
  assert.equal(avaliarPrecoReferencia(6767.71, analise).status, "acima");
  assert.equal(avaliarPrecoReferencia(2000, analise).status, "abaixo");
});

test("menos de 3 preços: dados insuficientes, sem mediana", () => {
  const pouco = analyzePrices([fonte("a", 4000), fonte("b", 4100)], { unidade: "UN" });
  const a = avaliarPrecoReferencia(4500, pouco);
  assert.equal(a.status, "dados insuficientes");
  assert.equal(a.mediana, undefined);
});
