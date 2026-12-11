import {
  describeExclusion,
  formatCurrency,
  type ExclusionReason,
  type PriceAnalysis,
} from "@/core";

import { REGIONS, type ResearchDataset } from "./datasets";

/**
 * Assistente simulado do protótipo: interpreta pedidos por palavras-chave e
 * responde só com dados da análise. Será substituído pela rota /api/chat (LLM + tools),
 * mantendo o mesmo contrato de ações.
 */
export type AssistantAction =
  /** `region` só quando a exclusão é um filtro por região (vira chip com "Desfazer"). */
  | { type: "exclude"; ids: string[]; justificativa: string; region?: string }
  | { type: "reset" }
  | { type: "tab"; tab: DocumentTab };

export type DocumentTab = "etp" | "mapa";

/** Linha estruturada de uma resposta (ex.: um preço desconsiderado e o motivo). */
export interface ReplyItem {
  title: string;
  value: string;
  detail: string;
  tone: ExclusionReason["tipo"];
}

export interface AssistantReply {
  text: string;
  actions: AssistantAction[];
  items?: ReplyItem[];
  /** Observação curta exibida abaixo dos itens. */
  note?: string;
}

interface Context {
  dataset: ResearchDataset;
  analysis: PriceAnalysis;
  hasExclusions: boolean;
}

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const has = (text: string, ...patterns: RegExp[]) => patterns.some((p) => p.test(text));

function findRegion(text: string) {
  if (/\bcentro[\s-]?oeste\b/.test(text)) return "centro-oeste";
  return Object.keys(REGIONS).find((key) => new RegExp(`\\b${key}\\b`).test(text)) ?? null;
}

export function summarize({ dataset, analysis }: Pick<Context, "dataset" | "analysis">): string {
  const destoantes = analysis.desconsiderados.filter((d) => d.motivo.tipo === "destoante").length;
  const unidade = analysis.desconsiderados.filter((d) => d.motivo.tipo === "unidade").length;
  const partes = [
    destoantes && `${destoantes} ${destoantes === 1 ? "valor destoante" : "valores destoantes"}`,
    unidade &&
      `${unidade} ${unidade === 1 ? "item em unidade divergente" : "itens em unidade divergente"}`,
  ].filter(Boolean);
  return (
    `Foram encontradas ${dataset.contratacoesEncontradas} contratações com resultado nos últimos 12 meses, das quais ${dataset.fontes.length} têm itens equivalentes. ` +
    `Há ${analysis.n} preços válidos e a mediana é de ${formatCurrency(analysis.mediana)}.` +
    (partes.length ? ` Foram desconsiderados ${partes.join(" e ")}.` : "") +
    " Deseja restringir a pesquisa a alguma região?"
  );
}

export function respond(input: string, ctx: Context): AssistantReply {
  const text = normalize(input);
  const { analysis } = ctx;

  if (has(text, /desfaz/, /restaur/, /\btodos\b/, /\bvolt/, /\blimpa/)) {
    return ctx.hasExclusions
      ? {
          text: "Todas as exclusões feitas pelo servidor foram desfeitas. A análise voltou ao resultado original.",
          actions: [{ type: "reset" }],
        }
      : { text: "Não há exclusões feitas pelo servidor para desfazer.", actions: [] };
  }

  const regionKey = findRegion(text);
  if (regionKey) {
    const region = REGIONS[regionKey];
    const fora = analysis.validos.filter((s) => !s.uf || !region.ufs.includes(s.uf));
    if (!fora.length) {
      return {
        text: `Todos os preços válidos já são de órgãos da região ${region.nome}.`,
        actions: [],
      };
    }
    if (fora.length === analysis.validos.length) {
      return {
        text: `Nenhum preço válido é de órgão da região ${region.nome}. Para manter a pesquisa com pelo menos três preços, a restrição não foi aplicada.`,
        actions: [],
      };
    }
    const restantes = analysis.n - fora.length;
    return {
      text:
        `Foram excluídos ${fora.length} ${fora.length === 1 ? "preço" : "preços"} de órgãos fora da região ${region.nome} (${region.ufs.join(", ")}). ` +
        `A análise foi recalculada e a justificativa foi registrada no mapa de preços.` +
        (restantes < 3 ? " Atenção: restam menos de três preços válidos." : ""),
      actions: [
        {
          type: "exclude",
          ids: fora.map((s) => s.id),
          justificativa: `Fora da região ${region.nome} (solicitado pelo servidor)`,
          region: region.nome,
        },
      ],
    };
  }

  if (has(text, /por ?que/, /exclu/, /desconsider/, /descart/, /destoante/, /outlier/)) {
    if (!analysis.desconsiderados.length) {
      return { text: "Nenhum preço foi desconsiderado nesta pesquisa.", actions: [] };
    }
    const total = analysis.desconsiderados.length;
    return {
      text: `${total === 1 ? "Foi desconsiderado 1 preço" : `Foram desconsiderados ${total} preços`}:`,
      items: analysis.desconsiderados.map(({ fonte, motivo }) => ({
        title: fonte.orgao,
        value: formatCurrency(fonte.valorUnitario),
        detail: describeExclusion(motivo),
        tone: motivo.tipo,
      })),
      note: analysis.limites
        ? `Intervalo de Tukey: ${formatCurrency(Math.max(analysis.limites.inferior, 0))} a ${formatCurrency(analysis.limites.superior)}.`
        : undefined,
      actions: [],
    };
  }

  if (has(text, /\betp\b/, /redig/, /estimativa/, /\btexto\b/)) {
    return {
      text: `A estimativa está na aba "Estimativa do ETP". Ela adota a mediana, ${formatCurrency(analysis.mediana)}, como valor estimado e cita as ${analysis.n} fontes utilizadas. Todos os valores do texto vêm da tabela.`,
      actions: [{ type: "tab", tab: "etp" }],
    };
  }

  if (has(text, /\bmapa\b/, /\bcsv\b/, /planilha/)) {
    return {
      text: 'O mapa de preços está na aba "Mapa de preços", com a situação e a justificativa de cada fonte. Ele pode ser exportado em CSV.',
      actions: [{ type: "tab", tab: "mapa" }],
    };
  }

  if (has(text, /median/, /\bmedia\b/, /metodo/, /criterio/, /tukey/, /calcul/)) {
    return {
      text:
        "O valor estimado é a mediana dos preços válidos, menos sensível a valores extremos do que a média. " +
        "Antes do cálculo, são desconsiderados os itens em unidade divergente e os valores fora do intervalo de Tukey (Q1 − 1,5 × IQR a Q3 + 1,5 × IQR). " +
        `Nesta pesquisa: mediana de ${formatCurrency(analysis.mediana)} e média de ${formatCurrency(analysis.media)}.`,
      actions: [],
    };
  }

  return {
    text: 'Neste protótipo, são aceitas solicitações como: "somente região Sul", "por que houve exclusões?", "como foi calculado?", "redigir a estimativa" e "desfazer as exclusões".',
    actions: [],
  };
}
