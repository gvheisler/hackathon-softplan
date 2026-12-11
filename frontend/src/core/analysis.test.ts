import assert from "node:assert/strict";
import { test } from "node:test";

import { analyzePrices } from "./analysis.ts";
import { median, quantile, tukeyFences } from "./stats.ts";
import type { PriceSource } from "./types.ts";

const src = (id: string, valorUnitario: number, unidade = "UN"): PriceSource => ({
  id,
  orgao: `Prefeitura Municipal ${id.toUpperCase()}`,
  descricao: "Notebook Core i7, 16 GB, SSD 512 GB",
  unidade,
  dataHomologacao: "2026-10-01",
  valorUnitario,
});

test("mediana e quantis (método do Excel)", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(quantile([1, 2, 3, 4, 5], 0.25), 2);
  const f = tukeyFences([5750, 5890, 5980, 6050, 6120, 6250, 6400]);
  assert.equal(f.q1, 5935);
  assert.equal(f.q3, 6185);
});

test("cenário da demonstração: desconsidera destoantes e kit", () => {
  const fontes = [
    src("a", 5890),
    src("b", 6120),
    src("c", 5750),
    src("d", 6400),
    src("e", 5980),
    src("f", 6250),
    src("g", 12900),
    src("h", 2390),
    src("i", 6050),
    src("j", 6890, "KIT"),
  ];
  const r = analyzePrices(fontes, { unidade: "UN" });

  assert.equal(r.n, 7);
  assert.equal(r.mediana, 6050);
  assert.equal(r.menor, 5750);
  assert.equal(r.maior, 6400);
  assert.equal(r.atendeMinimo, true);
  assert.deepEqual(r.desconsiderados.map((d) => [d.fonte.id, d.motivo.tipo]).sort(), [
    ["g", "destoante"],
    ["h", "destoante"],
    ["j", "unidade"],
  ]);
});

test("exclusão do servidor entra no mapa com justificativa", () => {
  const r = analyzePrices([src("a", 10), src("b", 11), src("c", 12)], {
    exclusoesServidor: { b: "Fora da região Sul" },
  });
  assert.equal(r.n, 2);
  assert.equal(r.atendeMinimo, false);
  assert.deepEqual(r.desconsiderados[0].motivo, {
    tipo: "servidor",
    justificativa: "Fora da região Sul",
  });
});

test("sem preços não quebra", () => {
  const r = analyzePrices([]);
  assert.equal(r.n, 0);
  assert.equal(r.mediana, 0);
  assert.equal(r.atendeMinimo, false);
});
