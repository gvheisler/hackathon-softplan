import type Anthropic from "@anthropic-ai/sdk";
import type { DatabaseSync } from "node:sqlite";

import { analyzePrices } from "../../core/analysis.ts";
import type { PriceAnalysis } from "../../core/types.ts";
import { consultarNorma } from "../normas/index.ts";
import { ConsultaInvalidaError, pesquisarPrecos, type ResultadoPesquisa } from "../pesquisa.ts";
import type { PncpSource } from "../types.ts";

/**
 * Tools do chat. As de dados rodam no servidor sobre o core determinístico;
 * as de "ação na tela" só validam e devolvem um evento para o front aplicar
 * (mesmo contrato do assistente simulado: exclude / reset / tab).
 */

export type AcaoTela =
  | { type: "exclude"; ids: string[]; justificativa: string }
  | { type: "reset" }
  | { type: "tab"; tab: "etp" | "mapa" };

/** O que a tela tem aberto agora; vem no corpo do POST /api/chat. */
export interface ContextoTela {
  consulta?: string;
  /** id da fonte → justificativa */
  exclusoes?: Record<string, string>;
}

export interface ToolDeps {
  db: DatabaseSync;
  fonte: PncpSource;
  contexto: ContextoTela;
}

export interface SaidaTool {
  conteudo: unknown;
  erro?: boolean;
  acao?: AcaoTela;
  pesquisa?: ResultadoPesquisa;
}

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "pesquisar_precos",
    description:
      "Pesquisa preços homologados no PNCP (últimos 12 meses) de UM computador descrito em texto livre, " +
      'ex.: "notebook i5 16gb ssd 512" ou "computador i3 8gb". Consulta a base local e, se faltar dado, o PNCP. ' +
      "Devolve mediana, quartis, n, confiança, avisos e as fontes com id, órgão, UF, data, valor e link. " +
      "Use quando o usuário pedir um produto novo ou diferente do que está na tela.",
    input_schema: {
      type: "object",
      properties: {
        consulta: {
          type: "string",
          description: "Tipo de equipamento + especificação, sem quantidade.",
        },
      },
      required: ["consulta"],
      additionalProperties: false,
    },
    strict: true,
    eager_input_streaming: true,
  },
  {
    name: "analisar_pesquisa_atual",
    description:
      "Reanalisa a pesquisa aberta na tela aplicando as exclusões atuais do servidor. " +
      "Use para responder perguntas sobre mediana, valores desconsiderados, motivos e fontes da tela.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    name: "desconsiderar_precos",
    description:
      "AÇÃO NA TELA: desconsidera fontes da pesquisa aberta, com justificativa registrada no mapa de preços. " +
      "Os ids vêm de analisar_pesquisa_atual. Devolve a análise recalculada.",
    input_schema: {
      type: "object",
      properties: {
        ids: { type: "array", items: { type: "string" }, description: "ids das fontes" },
        justificativa: {
          type: "string",
          description: "Motivo da exclusão, como constará no mapa de preços.",
        },
      },
      required: ["ids", "justificativa"],
      additionalProperties: false,
    },
    strict: true,
    eager_input_streaming: true,
  },
  {
    name: "restaurar_precos",
    description: "AÇÃO NA TELA: desfaz todas as exclusões feitas pelo servidor na pesquisa aberta.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    name: "abrir_documento",
    description: "AÇÃO NA TELA: abre a estimativa do ETP (etp) ou o mapa de preços (mapa).",
    input_schema: {
      type: "object",
      properties: { aba: { type: "string", enum: ["etp", "mapa"] } },
      required: ["aba"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "consultar_norma",
    description:
      "Busca trechos da base normativa: Lei 14.133/2021 (por artigo), Decreto Municipal 24.954/2023 " +
      "de Florianópolis (regulamenta a lei no município) e Edital PE 459/2026 de Florianópolis " +
      "(registro de preços de computadores e notebooks, com o Termo de Referência no anexo I). " +
      "Devolve os trechos mais relevantes com fonte, referência (artigo ou página/item) e texto. " +
      "Use para qualquer pergunta sobre regra, prazo, procedimento, requisito ou fundamento legal, " +
      "e para justificar a pesquisa de preços no ETP. Se a pergunta citar um artigo, inclua-o na consulta " +
      '(ex.: "art. 23 parâmetros pesquisa de preços").',
    input_schema: {
      type: "object",
      properties: {
        consulta: {
          type: "string",
          description: "Termos da busca em português, com as palavras que devem aparecer no texto.",
        },
        fonte: {
          type: "string",
          enum: ["todas", "lei_14133", "decreto_24954", "edital_459"],
          description: "Restringe a um documento; use todas quando não souber onde está.",
        },
      },
      required: ["consulta", "fonte"],
      additionalProperties: false,
    },
    strict: true,
  },
];

const MAX_FONTES_NO_RESULTADO = 40;

/** Resumo compacto para o modelo: números prontos, sem nada para ele calcular. */
export function resumirAnalise(analise: PriceAnalysis, pesquisa?: ResultadoPesquisa) {
  const validos = analise.validos.slice(0, MAX_FONTES_NO_RESULTADO).map((f) => ({
    id: f.id,
    orgao: f.orgao,
    uf: f.uf,
    data: f.dataHomologacao,
    valor: f.valorUnitario,
    descricao: f.descricao.slice(0, 160),
    link: f.url,
  }));
  return {
    titulo: pesquisa?.titulo,
    janela: pesquisa?.janela,
    confianca: pesquisa?.confianca,
    criterio: pesquisa?.criterio,
    avisos: pesquisa?.avisos,
    n: analise.n,
    atendeMinimo: analise.atendeMinimo,
    mediana: analise.mediana,
    media: analise.media,
    menor: analise.menor,
    maior: analise.maior,
    coeficienteVariacao: Number(analise.coeficienteVariacao.toFixed(4)),
    limites: analise.limites,
    validos,
    validosOmitidos: Math.max(0, analise.validos.length - validos.length),
    desconsiderados: analise.desconsiderados.map((d) => ({
      id: d.fonte.id,
      orgao: d.fonte.orgao,
      uf: d.fonte.uf,
      valor: d.fonte.valorUnitario,
      motivo: d.motivo,
    })),
  };
}

async function pesquisaDaTela(deps: ToolDeps): Promise<ResultadoPesquisa | null> {
  if (!deps.contexto.consulta) return null;
  // Só base local: a tela já foi montada com esses dados; não dispara coleta no meio da conversa.
  return pesquisarPrecos(deps.contexto.consulta, {
    db: deps.db,
    fonte: deps.fonte,
    coletarSobDemanda: false,
  });
}

const semTela: SaidaTool = {
  conteudo: { erro: "Não há pesquisa aberta na tela. Use pesquisar_precos primeiro." },
  erro: true,
};

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

export async function executarTool(
  nome: string,
  entrada: Record<string, unknown>,
  deps: ToolDeps,
): Promise<SaidaTool> {
  switch (nome) {
    case "pesquisar_precos": {
      const consulta = typeof entrada.consulta === "string" ? entrada.consulta.trim() : "";
      if (consulta.length < 3) return { conteudo: { erro: "consulta vazia" }, erro: true };
      try {
        const pesquisa = await pesquisarPrecos(consulta, { db: deps.db, fonte: deps.fonte });
        return { conteudo: resumirAnalise(pesquisa.analise, pesquisa), pesquisa };
      } catch (e) {
        if (e instanceof ConsultaInvalidaError)
          return { conteudo: { erro: e.message }, erro: true };
        throw e;
      }
    }

    case "analisar_pesquisa_atual": {
      const pesquisa = await pesquisaDaTela(deps);
      if (!pesquisa) return semTela;
      const analise = analyzePrices(pesquisa.fontes, {
        unidade: pesquisa.unidade,
        exclusoesServidor: deps.contexto.exclusoes ?? {},
      });
      return { conteudo: resumirAnalise(analise, pesquisa) };
    }

    case "desconsiderar_precos": {
      const { ids, justificativa } = entrada;
      if (
        !isStringArray(ids) ||
        !ids.length ||
        typeof justificativa !== "string" ||
        !justificativa.trim()
      )
        return { conteudo: { erro: "Informe ids (lista) e justificativa." }, erro: true };
      const pesquisa = await pesquisaDaTela(deps);
      if (!pesquisa) return semTela;
      const existentes = new Set(pesquisa.fontes.map((f) => f.id));
      const desconhecidos = ids.filter((id) => !existentes.has(id));
      if (desconhecidos.length)
        return {
          conteudo: { erro: "ids que não estão na pesquisa da tela", ids: desconhecidos },
          erro: true,
        };
      const exclusoes = {
        ...(deps.contexto.exclusoes ?? {}),
        ...Object.fromEntries(ids.map((id) => [id, justificativa.trim()])),
      };
      // A próxima tool do mesmo turno já enxerga a exclusão.
      deps.contexto.exclusoes = exclusoes;
      const analise = analyzePrices(pesquisa.fontes, {
        unidade: pesquisa.unidade,
        exclusoesServidor: exclusoes,
      });
      return {
        conteudo: resumirAnalise(analise, pesquisa),
        acao: { type: "exclude", ids, justificativa: justificativa.trim() },
      };
    }

    case "restaurar_precos": {
      deps.contexto.exclusoes = {};
      return { conteudo: { ok: true }, acao: { type: "reset" } };
    }

    case "abrir_documento": {
      const aba = entrada.aba;
      if (aba !== "etp" && aba !== "mapa")
        return { conteudo: { erro: "aba inválida" }, erro: true };
      return { conteudo: { ok: true }, acao: { type: "tab", tab: aba } };
    }

    case "consultar_norma": {
      const consulta = typeof entrada.consulta === "string" ? entrada.consulta.trim() : "";
      if (consulta.length < 3) return { conteudo: { erro: "consulta vazia" }, erro: true };
      const fonte =
        typeof entrada.fonte === "string" && entrada.fonte !== "todas" ? entrada.fonte : undefined;
      const r = await consultarNorma(consulta, { fonteId: fonte });
      return {
        conteudo: {
          trechos: r.trechos.map((t) => ({
            fonte: t.fonte,
            referencia: t.referencia,
            relevancia: t.relevancia,
            link: t.url,
            texto: t.texto,
          })),
          ...(r.trechos.length
            ? {}
            : { aviso: "Nada encontrado na base normativa para essa consulta." }),
          ...(r.indisponiveis.length
            ? {
                indisponiveis: r.indisponiveis,
                avisoIndisponiveis: "Fora da base agora; não cite de memória.",
              }
            : {}),
        },
      };
    }

    default:
      return { conteudo: { erro: `tool desconhecida: ${nome}` }, erro: true };
  }
}
