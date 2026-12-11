import type Anthropic from "@anthropic-ai/sdk";
import type { DatabaseSync } from "node:sqlite";

import { analyzePrices } from "../../core/analysis.ts";
import { avaliarPrecoReferencia } from "../../core/referencia.ts";
import type { PriceAnalysis } from "../../core/types.ts";
import { ConsultaInvalidaError, pesquisarPrecos, type ResultadoPesquisa } from "../pesquisa.ts";
import type { PncpSource } from "../types.ts";
import { chamarFerramentaPython } from "./agente-python.ts";

/**
 * Tools do chat. As de dados rodam no servidor sobre o core determinístico;
 * as de "ação na tela" só validam e devolvem um evento para o front aplicar
 * (mesmo contrato do assistente simulado: exclude / reset / tab).
 */

export type AcaoTela =
  | { type: "exclude"; ids: string[]; justificativa: string; region?: string }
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
    name: "restringir_ufs",
    description:
      "AÇÃO NA TELA: mantém só os preços de órgãos das UFs informadas e desconsidera os demais, " +
      'com justificativa. Para regiões, passe as UFs (ex.: Sul = ["PR", "SC", "RS"]). ' +
      "Não aplica se sobrarem menos de 3 preços. Devolve a análise recalculada.",
    input_schema: {
      type: "object",
      properties: {
        ufs: { type: "array", items: { type: "string" }, description: "Siglas das UFs a manter" },
        rotulo: { type: "string", description: 'Nome curto do filtro, ex.: "Sul"' },
        justificativa: { type: "string", description: "Motivo, como constará no mapa de preços." },
      },
      required: ["ufs", "rotulo", "justificativa"],
      additionalProperties: false,
    },
    strict: true,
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
    name: "avaliar_preco_referencia",
    description:
      "Compara um preço de referência informado pelo servidor (valor unitário em reais) com os preços válidos " +
      "da pesquisa aberta na tela, já com as exclusões. Devolve status (acima, abaixo, coerente ou dados " +
      "insuficientes), nível (alerta_forte, revisar, ok), mediana, faixa Q1–Q3, limites do IQR e a diferença " +
      "para a mediana em %. Use sempre que o usuário informar um preço para conferir.",
    input_schema: {
      type: "object",
      properties: {
        preco: { type: "number", description: "Preço unitário de referência em reais, ex.: 4500." },
      },
      required: ["preco"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "buscar_normas",
    description:
      "Busca trechos da Lei 14.133/2021, da IN SEGES/ME 65/2021, das IN 58/2022 e 81/2022, do Decreto " +
      "Municipal 24.954/2023 e do Edital PE 459/2026 de Florianópolis, divididos por artigo. Devolve fonte, " +
      'referência (ex.: "art. 23"), url e texto. Use sempre que a resposta citar base legal.',
    input_schema: {
      type: "object",
      properties: {
        pergunta: {
          type: "string",
          description:
            "Tema ou artigo procurado, ex.: 'pesquisa de preços contratações similares' ou 'art. 23'.",
        },
      },
      required: ["pergunta"],
      additionalProperties: false,
    },
    strict: true,
    eager_input_streaming: true,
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

    case "restringir_ufs": {
      const { ufs, rotulo, justificativa } = entrada;
      if (
        !isStringArray(ufs) ||
        !ufs.length ||
        typeof justificativa !== "string" ||
        !justificativa.trim()
      )
        return { conteudo: { erro: "Informe ufs (lista de siglas) e justificativa." }, erro: true };
      const pesquisa = await pesquisaDaTela(deps);
      if (!pesquisa) return semTela;
      const manter = new Set(ufs.map((u) => u.trim().toUpperCase()));
      const atual = analyzePrices(pesquisa.fontes, {
        unidade: pesquisa.unidade,
        exclusoesServidor: deps.contexto.exclusoes ?? {},
      });
      const fora = atual.validos
        .filter((f) => !f.uf || !manter.has(f.uf.toUpperCase()))
        .map((f) => f.id);
      if (!fora.length)
        return {
          conteudo: {
            aviso: "Todos os preços válidos já são dessas UFs.",
            ...resumirAnalise(atual, pesquisa),
          },
        };
      if (atual.validos.length - fora.length < 3)
        return {
          conteudo: {
            aviso: `Sobrariam ${atual.validos.length - fora.length} preço(s); o filtro não foi aplicado para manter o mínimo de 3.`,
          },
        };
      return executarTool("desconsiderar_precos", { ids: fora, justificativa }, deps).then((r) =>
        r.acao?.type === "exclude"
          ? {
              ...r,
              acao: {
                ...r.acao,
                region:
                  typeof rotulo === "string" && rotulo.trim()
                    ? rotulo.trim()
                    : [...manter].join(", "),
              },
            }
          : r,
      );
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

    case "avaliar_preco_referencia": {
      const preco = typeof entrada.preco === "number" ? entrada.preco : Number.NaN;
      if (!Number.isFinite(preco) || preco <= 0)
        return { conteudo: { erro: "preço de referência inválido" }, erro: true };
      const pesquisa = await pesquisaDaTela(deps);
      if (!pesquisa) return semTela;
      const analise = analyzePrices(pesquisa.fontes, {
        unidade: pesquisa.unidade,
        exclusoesServidor: deps.contexto.exclusoes ?? {},
      });
      return {
        conteudo: {
          item: pesquisa.titulo,
          ...avaliarPrecoReferencia(preco, analise),
          fontes: analise.validos
            .slice(0, 5)
            .map((f) => f.url)
            .filter(Boolean),
        },
      };
    }

    case "buscar_normas": {
      const pergunta = typeof entrada.pergunta === "string" ? entrada.pergunta.trim() : "";
      if (!pergunta) return { conteudo: { erro: "pergunta vazia" }, erro: true };
      return chamarFerramentaPython("buscar_normas", { pergunta, k: 5 });
    }

    default:
      return { conteudo: { erro: `tool desconhecida: ${nome}` }, erro: true };
  }
}
