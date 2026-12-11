import assert from "node:assert/strict";
import { test } from "node:test";

import { executarTool, type ToolDeps } from "../chat/tools.ts";
import { abrirDb } from "../db.ts";
import { artigoCitado, IndiceNormas, tokens } from "./busca.ts";
import { consultarNorma, lerFontes, montarBase } from "./index.ts";
import { htmlParaTexto, limparPaginas, trechosDeDocumento, type FonteNorma } from "./texto.ts";

process.env.ETTO_NORMAS_OFFLINE = "1";

const LEI: FonteNorma = {
  id: "lei_x",
  arquivo: "x.txt",
  fonte: "Lei X",
  tipo: "lei",
  url: "https://exemplo/lei",
};

const textoLei = [
  "Ementa da lei.",
  "Art. 1º Esta Lei trata de licitações.",
  "Art. 2º O valor estimado considera a pesquisa de preços em bancos públicos.",
  "Parágrafo único. Art. 75 da outra lei não abre artigo novo.",
  "Art. 3º Prazo de entrega de bens.",
  "Art. 4º Garantia contratual.",
  "Art. 5º Disposições finais.",
].join("\n");

test("html do Planalto: tira tags, entidades e texto revogado", () => {
  const t = htmlParaTexto(
    "<p>Art. 1&ordm; Vigente&nbsp;texto.</p><p><strike>Art. 2º Revogado.</strike></p><p>Art. 3&#186; Ok</p>",
  );
  assert.match(t, /Art\. 1º Vigente texto\./);
  assert.doesNotMatch(t, /Revogado/);
  assert.match(t, /Art\. 3º Ok/);
});

test("limparPaginas remove cabeçalho e rodapé repetidos e caracteres invisíveis", () => {
  const zwsp = String.fromCharCode(0x200b);
  const corpo = ["Objeto da compra", "Prazo de entrega", "Garantia", "Habilitação"];
  const paginas = corpo.map((c, n) => `PREFEITURA X\n${n + 1}.${zwsp} ${c}\nPágina ${n + 1}/4`);
  const limpas = limparPaginas(paginas.join("\f"));
  assert.deepEqual(limpas, [
    "1. Objeto da compra",
    "2. Prazo de entrega",
    "3. Garantia",
    "4. Habilitação",
  ]);
});

test("lei é dividida por artigo, sem quebrar em citação de outro artigo", () => {
  const trechos = trechosDeDocumento(LEI, textoLei);
  assert.deepEqual(
    trechos.map((t) => t.referencia),
    ["art. 1", "art. 2", "art. 3", "art. 4", "art. 5"],
  );
  assert.match(trechos[1].texto, /Art\. 75 da outra lei/);
  assert.equal(trechos[1].url, "https://exemplo/lei#art2");
});

test("busca: termos, artigo citado primeiro e filtro por fonte", () => {
  assert.deepEqual(tokens("Preços nos Bancos públicos"), ["preco", "banco", "publico"]);
  assert.equal(artigoCitado("o que diz o art. 23?"), 23);
  assert.equal(artigoCitado("artigo 75 inciso II"), 75);

  const indice = new IndiceNormas(trechosDeDocumento(LEI, textoLei));
  assert.equal(indice.buscar("pesquisa de preços")[0].referencia, "art. 2");
  assert.equal(indice.buscar("art. 4 entrega")[0].referencia, "art. 4");
  assert.equal(indice.buscar("pesquisa", { fonteId: "outra" }).length, 0);
});

test("base real: decreto municipal e edital de Florianópolis", async () => {
  const base = montarBase(lerFontes());
  const preco = await consultarNorma("valor estimado aquisição de bens pesquisa de preços", {
    base,
    fonteId: "decreto_24954",
  });
  assert.equal(preco.trechos[0].referencia, "art. 25");

  const hab = await consultarNorma("documentos de habilitação regularidade fiscal", {
    base,
    fonteId: "edital_459",
  });
  assert.ok(hab.trechos.length);
  assert.match(hab.trechos[0].referencia, /^p\. \d+/);
});

test("tool consultar_norma devolve trechos citáveis", async () => {
  const deps = { contexto: {} } as unknown as ToolDeps;
  deps.db = abrirDb(":memory:");
  const saida = await executarTool(
    "consultar_norma",
    { consulta: "art. 46 ata de registro de preços validade", fonte: "decreto_24954" },
    deps,
  );
  const conteudo = saida.conteudo as { trechos: { fonte: string; referencia: string }[] };
  assert.ok(!saida.erro);
  assert.equal(conteudo.trechos[0].referencia, "art. 46");
  assert.match(conteudo.trechos[0].fonte, /Decreto Municipal 24\.954/);

  const vazia = await executarTool("consultar_norma", { consulta: "", fonte: "todas" }, deps);
  assert.ok(vazia.erro);
});
