import assert from "node:assert/strict";
import { test } from "node:test";

import { analyzePrices } from "./analysis.ts";
import { buildEtpEstimate, buildPriceMap, formatDate, priceMapToCsv } from "./documents.ts";
import type { PriceSource } from "./types.ts";

const src = (id: string, valorUnitario: number, unidade = "UN"): PriceSource => ({
  id,
  orgao: `Prefeitura Municipal ${id.toUpperCase()}`,
  descricao: "Item; com ponto e vírgula",
  unidade,
  dataHomologacao: "2026-10-14",
  valorUnitario,
});

test("formata data ISO sem fuso", () => {
  assert.equal(formatDate("2026-10-14"), "14/10/2026");
});

test("texto do ETP usa somente valores da análise", () => {
  const a = analyzePrices([src("a", 100), src("b", 110), src("c", 120), src("d", 900)], {
    unidade: "UN",
  });
  const text = buildEtpEstimate(
    { item: "Item", periodoMeses: 12, abrangencia: "nacional" },
    a,
  ).join("\n");
  assert.match(text, /R\$\s110,00 por unidade/);
  assert.match(text, /desconsiderados 1 valores/);
  assert.doesNotMatch(text, /900/);
});

test("mapa de preços e CSV", () => {
  const a = analyzePrices([src("a", 10), src("b", 11, "CX")], { unidade: "UN" });
  const rows = buildPriceMap(a);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].situacao, "desconsiderado");
  const csv = priceMapToCsv(rows);
  assert.match(csv, /"Item; com ponto e vírgula"/);
  assert.match(csv, /10,00;Válido/);
});
