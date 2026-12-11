import assert from "node:assert/strict";
import { test } from "node:test";

import { classificarItem } from "./classificacao.ts";
import { situacaoData, inicioDaJanela } from "./janela.ts";
import { compararSpec, validarConsulta } from "./matching.ts";
import { descreverSpec, parseSpec } from "./spec.ts";

test("consulta do usuário: tipo + spec, sem quantidade", () => {
  const s = parseSpec("computador i3 de 16gb");
  assert.equal(s.categoria, "desktop");
  assert.equal(s.cpu, "i3");
  assert.equal(s.ramGb, 16);
  assert.equal(s.armazenamentoGb, null);
  assert.equal(descreverSpec(s), "Computador desktop Core i3, 16 GB de RAM");

  const n = parseSpec("notebook i5 16gb ssd 512");
  assert.deepEqual(
    [n.categoria, n.cpu, n.ramGb, n.armazenamentoGb, n.armazenamentoTipo],
    ["notebook", "i5", 16, 512, "ssd"],
  );
  assert.equal(parseSpec("notebook i5 8gb 256 ssd").ramGb, 8);
  assert.equal(parseSpec("computador portátil i7 13ª geração").categoria, "notebook");
  assert.equal(parseSpec("computador portátil i7 13ª geração").geracao, 13);
});

test("descrições reais do PNCP", () => {
  const d = parseSpec(
    "MICROCOMPUTADOR PROCESSADOR INTEL CORE I5-12400, MEMORIA RAM 8GB DDR4, SSD 240GB",
  );
  assert.deepEqual(
    [d.categoria, d.cpu, d.geracao, d.ramGb, d.armazenamentoGb],
    ["desktop", "i5", 12, 8, 256],
  );

  const c = parseSpec(
    "NOTEBOOK, TELA 15,6”, PROCESSADOR INTEL CELERON DUAL CORE N4500, MEMÓRIA RAM 4GB, ARMAZENAMENTO 128GB EMMC",
  );
  assert.deepEqual(
    [c.cpu, c.ramGb, c.armazenamentoGb, c.armazenamentoTipo, c.telaPol],
    ["entrada", 4, 128, "emmc", 15.6],
  );

  // 4 dígitos começando por 1 = 10ª+ geração mobile; 1 TB vira 1024
  const r = parseSpec("Notebook Core i5-1235U 16GB DDR4 SSD 1TB");
  assert.deepEqual([r.geracao, r.armazenamentoGb], [12, 1024]);
  assert.equal(parseSpec("Notebook Ryzen 5 5500U, 8GB").cpu, "ryzen5");
  // memória de vídeo não é RAM
  assert.equal(parseSpec("Notebook i7, placa de vídeo 4GB GDDR6, 16GB RAM").ramGb, 16);
  assert.equal(parseSpec("Chromebook 4GB").categoria, "chromebook");
});

test("comparação: exata, parcial (spec omitida) e incompatível", () => {
  const pedido = parseSpec("notebook i5 16gb");
  assert.equal(compararSpec(pedido, parseSpec("Notebook Core i5 16GB RAM SSD 512")).nivel, "exata");
  const parcial = compararSpec(pedido, parseSpec("Notebook i5"));
  assert.equal(parcial.nivel, "parcial");
  assert.deepEqual(parcial.naoInformados, ["memória RAM"]);
  assert.equal(compararSpec(pedido, parseSpec("Notebook Core i5 8GB RAM")).nivel, "incompativel");
  assert.equal(
    compararSpec(pedido, parseSpec("Microcomputador i5 16GB RAM")).nivel,
    "incompativel",
  );
  // geração diferente só alerta
  const ger = compararSpec(
    parseSpec("notebook i5 12ª geração 16gb"),
    parseSpec("Notebook i5 13ª geração 16GB RAM"),
  );
  assert.equal(ger.nivel, "parcial");
});

test("consulta sem tipo ou sem característica é recusada", () => {
  assert.match(validarConsulta(parseSpec("i5 16gb"))!, /tipo de equipamento/);
  assert.match(validarConsulta(parseSpec("geladeira frost free"))!, /tipo de equipamento/);
  assert.match(validarConsulta(parseSpec("notebook bom"))!, /ao menos uma característica/);
  assert.equal(validarConsulta(parseSpec("notebook i5")), null);
});

test("janela de 12 meses e data futura (IN SEGES 65/2021, art. 5º, II)", () => {
  const hoje = new Date("2026-12-11T12:00:00Z");
  assert.equal(inicioDaJanela(hoje), "2025-12-11");
  assert.equal(situacaoData("2026-06-01", hoje), "ok");
  assert.equal(situacaoData("2025-12-10", hoje), "antiga");
  assert.equal(situacaoData("2026-12-14", hoje), "futura");
  assert.equal(situacaoData(null, hoje), "invalida");
});

test("classificação separa computador de acessório, serviço e móvel", () => {
  assert.deepEqual(classificarItem("Notebook Core i5 16GB", 4500), {
    categoria: "notebook",
    motivo: "",
  });
  assert.equal(
    classificarItem("Mochila para notebook", 150).motivo,
    "acessorio_ou_servico:mochila",
  );
  assert.equal(classificarItem("Mesa para computador", 900).motivo, "acessorio_ou_servico:mesa");
  assert.equal(
    classificarItem("Serviço de manutenção de computadores", 3000).motivo,
    "acessorio_ou_servico:servico",
  );
  assert.equal(classificarItem("Kit notebook i5 com mouse e mochila", 5000).motivo, "");
  assert.equal(classificarItem("Microcomputador i5 8GB", 900).motivo, "valor_incompativel_<1500");
  assert.equal(classificarItem("Cadeira giratória", 900).motivo, "nao_e_computador");
});
