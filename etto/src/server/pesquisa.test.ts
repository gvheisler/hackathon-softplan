import assert from "node:assert/strict";
import { test } from "node:test";

import { executarTool } from "./chat/tools.ts";
import { coletar } from "./coleta.ts";
import { abrirDb } from "./db.ts";
import { ConsultaInvalidaError, pesquisarPrecos } from "./pesquisa.ts";
import { enriquecer, salvarPrecos } from "./repositorio.ts";
import type { CompraPncp, ItemPncp, PncpSource, PrecoRegistro, ResultadoPncp } from "./types.ts";

const HOJE = new Date("2026-12-11T12:00:00Z");

function preco(
  id: string,
  descricao: string,
  valor: number,
  data: string,
  extra: Partial<PrecoRegistro> = {},
): PrecoRegistro {
  return {
    id,
    descricao,
    infoComplementar: null,
    orgao: `Prefeitura ${id}`,
    unidadeOrgao: null,
    uf: "SC",
    municipio: null,
    fornecedor: `Fornecedor ${id}`,
    cnpjFornecedor: `000${id}`,
    unidadeMedida: "Unidade",
    quantidade: 1,
    valorEstimado: null,
    valorUnitario: valor,
    dataResultado: data,
    dataPublicacao: data,
    link: `https://pncp.gov.br/app/editais/${id}`,
    apiResultado: null,
    ...extra,
  };
}

function base(registros: PrecoRegistro[]) {
  const db = abrirDb(":memory:");
  salvarPrecos(
    db,
    registros.map((r) => enriquecer(r, "seed", "2026-12-01T00:00:00.000Z")),
  );
  return db;
}

/** PNCP falso: uma compra de desktop com um item e um resultado. */
function pncpFalso() {
  const chamadas = { busca: 0, itens: 0, resultados: 0 };
  const compra: CompraPncp = {
    cnpj: "12345678000199",
    ano: 2026,
    sequencial: 7,
    orgao: "Município X",
    unidadeOrgao: null,
    uf: "PR",
    municipio: "X",
    dataPublicacao: "2026-11-01",
    temResultado: true,
    cancelada: false,
  };
  const itens: ItemPncp[] = [
    {
      numeroItem: 1,
      descricao: "Microcomputador Core i3 16GB RAM SSD 256GB",
      materialOuServico: "M",
      unidadeMedida: "UN",
    },
    { numeroItem: 2, descricao: "Mesa para computador", materialOuServico: "M" },
  ];
  const resultados: ResultadoPncp[] = [
    {
      sequencialResultado: 1,
      valorUnitarioHomologado: 3900,
      dataResultado: "2026-11-20",
      nomeRazaoSocialFornecedor: "ACME",
      niFornecedor: "1",
    },
  ];
  const fonte: PncpSource = {
    async buscarCompras(_t, pagina) {
      chamadas.busca++;
      return pagina === 1 ? [compra] : [];
    },
    async itens() {
      chamadas.itens++;
      return itens;
    },
    async resultados() {
      chamadas.resultados++;
      return resultados;
    },
  };
  return { fonte, chamadas };
}

const notebooks = [
  preco("a", "Notebook Core i5 16GB RAM SSD 512GB", 4500, "2026-10-01"),
  preco("b", "Notebook i5 16GB DDR4 SSD 512", 4700, "2026-09-01"),
  preco("c", "Notebook Core i5 16GB RAM", 4600, "2026-08-01"),
  preco("d", "Notebook Core i5 16 GB memória RAM", 4400, "2026-07-01"),
  preco("e", "Notebook Core i5 16GB RAM", 4800, "2026-06-01"),
  preco("velho", "Notebook Core i5 16GB RAM", 3000, "2025-10-01"),
  preco("futuro", "Notebook Core i5 16GB RAM", 4500, "2026-12-14"),
  preco("i7", "Notebook Core i7 16GB RAM", 6500, "2026-10-01"),
  // republicação: mesmo fornecedor, órgão, descrição e valor de "a"
  preco("a2", "Notebook Core i5 16GB RAM SSD 512GB", 4500, "2026-10-02", {
    orgao: "Prefeitura a",
    fornecedor: "Fornecedor a",
    cnpjFornecedor: "000a",
  }),
];

test("cache hit: base local suficiente e fresca não vai ao PNCP; janela e duplicata aplicadas", async () => {
  const db = base(notebooks);
  db.prepare(
    "INSERT INTO coletas (gatilho, categoria, iniciada_em, terminada_em) VALUES ('periodica', 'notebook', ?, ?)",
  ).run("2026-12-11T10:00:00.000Z", "2026-12-11T10:05:00.000Z");
  const { fonte, chamadas } = pncpFalso();

  const r = await pesquisarPrecos("notebook i5 16gb", { db, fonte, hoje: HOJE });
  assert.equal(chamadas.busca, 0);
  assert.equal(r.criterio, "exata");
  const ids = r.fontes.map((f) => f.id).sort();
  // sem velho, futuro, i7; da republicação fica a mais recente (a2)
  assert.deepEqual(ids, ["a2", "b", "c", "d", "e"]);
  assert.equal(r.base.duplicadas, 1);
  assert.equal(r.analise.mediana, 4600);
  assert.equal(r.janela.desde, "2025-12-11");
});

test("cache miss: poucos preços da spec → coleta no PNCP, grava e responde com o dado novo", async () => {
  const db = base(notebooks);
  const { fonte, chamadas } = pncpFalso();

  const r = await pesquisarPrecos("computador i3 16gb", { db, fonte, hoje: HOJE });
  assert.equal(chamadas.busca > 0, true);
  // 2 gravados: o microcomputador (válido) e a mesa (descartada, fica para auditoria)
  assert.equal(r.base.coleta?.precosNovos, 2);
  assert.deepEqual(
    r.fontes.map((f) => f.id),
    ["12345678000199-2026-7-1-1"],
  );
  assert.equal(r.analise.atendeMinimo, false);
  assert.ok(r.avisos.some((a) => /Menos de 3/.test(a)));

  // Logo em seguida: não insiste no PNCP (espera de 1 h) e a compra já está marcada.
  const antes = chamadas.busca;
  await pesquisarPrecos("computador i3 16gb", { db, fonte, hoje: HOJE });
  assert.equal(chamadas.busca, antes);
});

test("base suficiente mas velha: responde na hora e agenda atualização em segundo plano", async () => {
  const db = base(notebooks);
  const { fonte, chamadas } = pncpFalso();
  const agendadas: Array<() => Promise<unknown>> = [];

  const r = await pesquisarPrecos("notebook i5 16gb", {
    db,
    fonte,
    hoje: HOJE,
    emSegundoPlano: (t) => agendadas.push(t),
  });
  assert.equal(r.base.atualizacaoAgendada, true);
  assert.equal(chamadas.busca, 0);
  assert.equal(agendadas.length, 1);
  await agendadas[0]();
  assert.equal(chamadas.busca > 0, true);
});

test("PNCP fora do ar não derruba a pesquisa", async () => {
  const db = base(notebooks);
  const fonte: PncpSource = {
    buscarCompras: async () => {
      throw new Error("HTTP 503");
    },
    itens: async () => [],
    resultados: async () => [],
  };
  const r = await pesquisarPrecos("notebook i5 16gb ssd 512", { db, fonte, hoje: HOJE });
  assert.ok(r.avisos.some((a) => /PNCP indisponível/.test(a)));
  assert.ok(r.fontes.length > 0);
});

test("consulta fora do nicho é recusada com mensagem para o usuário", async () => {
  const db = base([]);
  await assert.rejects(
    pesquisarPrecos("geladeira 300 litros", { db, fonte: pncpFalso().fonte, hoje: HOJE }),
    ConsultaInvalidaError,
  );
});

test("tool desconsiderar_precos valida ids e devolve ação + análise recalculada", async () => {
  const db = base(notebooks);
  const deps = {
    db,
    fonte: pncpFalso().fonte,
    contexto: { consulta: "notebook i5 16gb", exclusoes: {} },
  };

  const ruim = await executarTool(
    "desconsiderar_precos",
    { ids: ["xyz"], justificativa: "teste" },
    deps,
  );
  assert.equal(ruim.erro, true);

  const ok = await executarTool(
    "desconsiderar_precos",
    { ids: ["e"], justificativa: "Fora da região" },
    deps,
  );
  assert.deepEqual(ok.acao, { type: "exclude", ids: ["e"], justificativa: "Fora da região" });
  const conteudo = ok.conteudo as { desconsiderados: Array<{ id: string }> };
  assert.ok(conteudo.desconsiderados.some((d) => d.id === "e"));
  assert.deepEqual(deps.contexto.exclusoes, { e: "Fora da região" });
});

test("falha da busca numa página não invalida o que já foi coletado", async () => {
  const db = base([]);
  const { fonte } = pncpFalso();
  const instavel: PncpSource = {
    ...fonte,
    buscarCompras: async (termo, pagina, signal) => {
      if (pagina > 1) throw new Error("HTTP 503");
      return fonte.buscarCompras(termo, pagina, signal);
    },
  };
  const r = await coletar(db, instavel, { categoria: "desktop", gatilho: "periodica", hoje: HOJE });
  assert.equal(r.erro, null);
  assert.equal(r.comprasVarridas, 1);
});

test("tool restringir_ufs exclui quem está fora e respeita o mínimo de 3", async () => {
  const db = base([
    ...notebooks,
    preco("f", "Notebook Core i5 16GB RAM", 4550, "2026-10-05", { uf: "BA" }),
  ]);
  const deps = {
    db,
    fonte: pncpFalso().fonte,
    contexto: { consulta: "notebook i5 16gb", exclusoes: {} },
  };
  const ok = await executarTool(
    "restringir_ufs",
    { ufs: ["SC"], rotulo: "SC", justificativa: "Só SC" },
    deps,
  );
  assert.deepEqual(ok.acao, { type: "exclude", ids: ["f"], justificativa: "Só SC", region: "SC" });
  const negado = await executarTool(
    "restringir_ufs",
    { ufs: ["BA"], rotulo: "BA", justificativa: "Só BA" },
    deps,
  );
  assert.equal(negado.acao, undefined);
});
