import type { DatabaseSync } from "node:sqlite";

import { analyzePrices, MIN_PRECOS } from "../core/analysis.ts";
import { inicioDaJanela, JANELA_MESES } from "../core/janela.ts";
import { compararSpec, validarConsulta, type Similaridade } from "../core/matching.ts";
import {
  descreverSpec,
  normalizarTexto,
  parseSpec,
  type Categoria,
  type ComputerSpec,
} from "../core/spec.ts";
import type { PriceAnalysis, PriceSource } from "../core/types.ts";
import { coletar, TERMOS, type OpcoesColeta, type ResumoColeta } from "./coleta.ts";
import { listarValidos, normalizarUnidade, ultimaColeta } from "./repositorio.ts";
import type { PncpSource, PrecoArmazenado } from "./types.ts";

/** Abaixo disso de preços com spec confirmada, a pesquisa vai ao PNCP antes de responder. */
export const ALVO_EXATAS = 5;
/** Com poucos dados, não insiste no PNCP a cada busca: espera esse intervalo. */
export const ESPERA_RECOLETA_MS = 60 * 60_000;
/** Mesmo com dados suficientes, base mais velha que isso é atualizada sob demanda. */
export const VALIDADE_BASE_MS = 24 * 60 * 60_000;

export interface FontePesquisa extends PriceSource {
  similaridade: Similaridade;
  spec: ComputerSpec;
  quantidade: number | null;
}

export type Confianca = "alta" | "media" | "baixa";

export interface ResultadoPesquisa {
  consulta: string;
  spec: ComputerSpec;
  /** Mesmo formato de `ResearchDataset` do front: título, sinônimos, unidade, contratações e fontes. */
  titulo: string;
  sinonimos: string[];
  unidade: string;
  contratacoesEncontradas: number;
  fontes: FontePesquisa[];
  analise: PriceAnalysis;
  /** Quais fontes entraram no cálculo. */
  criterio: "exata" | "exata_e_parcial";
  confianca: Confianca;
  janela: { desde: string; ate: string; meses: number };
  base: {
    exatas: number;
    parciais: number;
    incompativeis: number;
    duplicadas: number;
    coleta: ResumoColeta | null;
    ultimaColeta: string | null;
    atualizacaoAgendada: boolean;
  };
  avisos: string[];
}

export class ConsultaInvalidaError extends Error {
  readonly spec: ComputerSpec;
  constructor(mensagem: string, spec: ComputerSpec) {
    super(mensagem);
    this.spec = spec;
  }
}

export interface DepsPesquisa {
  db: DatabaseSync;
  fonte: PncpSource;
  hoje?: Date;
  /** false = só base local (ex.: modo offline, testes). */
  coletarSobDemanda?: boolean;
  prazoColetaMs?: number;
  /**
   * Agenda trabalho depois da resposta (no Next: `after()`). Com ele, base velha mas
   * suficiente responde na hora e atualiza em segundo plano (stale-while-revalidate).
   */
  emSegundoPlano?: (tarefa: () => Promise<unknown>) => void;
  log?: (msg: string) => void;
}

/** Uma coleta por categoria por vez: buscas simultâneas esperam a mesma coleta. */
const emAndamento = new Map<Categoria, Promise<ResumoColeta>>();

function coletarUnica(
  db: DatabaseSync,
  fonte: PncpSource,
  categoria: Categoria,
  opcoes: Omit<OpcoesColeta, "categoria" | "gatilho">,
): Promise<ResumoColeta> {
  const atual = emAndamento.get(categoria);
  if (atual) return atual;
  const p = coletar(db, fonte, { ...opcoes, categoria, gatilho: "sob_demanda" }).finally(() =>
    emAndamento.delete(categoria),
  );
  emAndamento.set(categoria, p);
  return p;
}

/** Mesma compra republicada ou ata repetida: mesmo fornecedor, órgão, descrição e valor. */
function chaveDuplicidade(p: PrecoArmazenado): string {
  return [
    p.cnpjFornecedor ?? "",
    normalizarTexto(p.orgao),
    normalizarTexto(p.descricao).slice(0, 120),
    p.valorUnitario.toFixed(2),
  ].join("|");
}

function paraFonte(p: PrecoArmazenado, similaridade: Similaridade): FontePesquisa {
  return {
    id: p.id,
    orgao:
      p.municipio && !normalizarTexto(p.orgao).includes(normalizarTexto(p.municipio))
        ? `${p.orgao} (${p.municipio})`
        : p.orgao,
    uf: p.uf ?? undefined,
    fornecedor: p.fornecedor ?? undefined,
    descricao: p.descricao,
    // Normaliza de novo na leitura: base gravada com regra antiga continua coerente.
    unidade: normalizarUnidade(p.unidadeMedida),
    dataHomologacao: p.dataResultado ?? "",
    valorUnitario: p.valorUnitario,
    url: p.link,
    quantidade: p.quantidade,
    similaridade,
    spec: {
      categoria: p.categoria,
      cpu: p.cpu,
      cpuModelo: p.cpuModelo,
      geracao: p.geracao,
      ramGb: p.ramGb,
      armazenamentoGb: p.armazenamentoGb,
      armazenamentoTipo: p.armazenamentoTipo,
      telaPol: p.telaPol,
    },
  };
}

function casar(db: DatabaseSync, spec: ComputerSpec, desde: string, ate: string) {
  const vistos = new Set<string>();
  let duplicadas = 0;
  const exatas: FontePesquisa[] = [];
  const parciais: FontePesquisa[] = [];
  let incompativeis = 0;
  for (const p of listarValidos(db, spec.categoria!, desde, ate)) {
    const sim = compararSpec(spec, p);
    if (sim.nivel === "incompativel") {
      incompativeis++;
      continue;
    }
    const k = chaveDuplicidade(p);
    if (vistos.has(k)) {
      duplicadas++;
      continue;
    }
    vistos.add(k);
    (sim.nivel === "exata" ? exatas : parciais).push(paraFonte(p, sim));
  }
  return { exatas, parciais, incompativeis, duplicadas };
}

/**
 * Pesquisa de preços de UM computador (sem quantidade) descrito em texto livre.
 * Cache-aside: lê a base local; se faltar preço com spec confirmada (ou a base da
 * categoria estiver velha), coleta no PNCP dentro de um prazo, grava e relê.
 * Só entram resultados dos últimos 12 meses (IN SEGES 65/2021, art. 5º, II).
 */
export async function pesquisarPrecos(
  consulta: string,
  deps: DepsPesquisa,
): Promise<ResultadoPesquisa> {
  const {
    db,
    fonte,
    hoje = new Date(),
    coletarSobDemanda = true,
    prazoColetaMs = 20_000,
    emSegundoPlano,
    log,
  } = deps;
  const spec = parseSpec(consulta);
  const invalida = validarConsulta(spec);
  if (invalida) throw new ConsultaInvalidaError(invalida, spec);
  const categoria = spec.categoria!;

  const desde = inicioDaJanela(hoje);
  const ate = hoje.toISOString().slice(0, 10);
  const avisos: string[] = [];

  let casados = casar(db, spec, desde, ate);
  let coleta: ResumoColeta | null = null;
  let ultima = ultimaColeta(db, categoria);
  let atualizacaoAgendada = false;

  if (coletarSobDemanda) {
    const idade = ultima ? hoje.getTime() - new Date(ultima).getTime() : Infinity;
    const faltaDado = casados.exatas.length < ALVO_EXATAS && idade > ESPERA_RECOLETA_MS;
    const baseVelha = idade > VALIDADE_BASE_MS;
    if (faltaDado || (baseVelha && !emSegundoPlano)) {
      // Cache miss: vai ao PNCP antes de responder, com prazo.
      coleta = await coletarUnica(db, fonte, categoria, { hoje, prazoMs: prazoColetaMs, log });
      ultima = ultimaColeta(db, categoria);
      if (coleta.erro)
        avisos.push(`PNCP indisponível agora; resultado só com a base local (${coleta.erro}).`);
      else if (coleta.interrompida)
        avisos.push(
          "A consulta ao PNCP atingiu o tempo limite; buscas seguintes continuam de onde parou.",
        );
      if (coleta.precosNovos) casados = casar(db, spec, desde, ate);
    } else if (baseVelha && emSegundoPlano) {
      // Dado suficiente mas velho: responde já e atualiza depois.
      atualizacaoAgendada = true;
      emSegundoPlano(() =>
        coletarUnica(db, fonte, categoria, { hoje, prazoMs: 4 * prazoColetaMs, log }),
      );
    }
  }

  const { exatas, parciais, incompativeis, duplicadas } = casados;
  const usarParciais = exatas.length < MIN_PRECOS;
  const fontes = usarParciais ? [...exatas, ...parciais] : exatas;
  if (usarParciais && parciais.length)
    avisos.push(
      `Só ${exatas.length} preço(s) com a especificação confirmada; incluí ${parciais.length} com descrição incompleta no PNCP. Confira os itens antes de usar no ETP.`,
    );

  const analise = analyzePrices(fontes, { unidade: "UN" });
  if (!analise.atendeMinimo)
    avisos.push(
      `Menos de ${MIN_PRECOS} preços válidos: complemente com outras fontes do art. 5º da IN SEGES nº 65/2021 ou justifique a excepcionalidade.`,
    );

  const cv = analise.coeficienteVariacao;
  const confianca: Confianca =
    !usarParciais && analise.n >= ALVO_EXATAS && cv <= 0.25
      ? "alta"
      : analise.atendeMinimo && cv <= 0.35
        ? "media"
        : "baixa";

  const compras = new Set(fontes.map((f) => f.id.split("-").slice(0, 3).join("-")));
  return {
    consulta,
    spec,
    titulo: descreverSpec(spec),
    sinonimos: TERMOS[categoria],
    unidade: "UN",
    contratacoesEncontradas: compras.size,
    fontes,
    analise,
    criterio: usarParciais ? "exata_e_parcial" : "exata",
    confianca,
    janela: { desde, ate, meses: JANELA_MESES },
    base: {
      exatas: exatas.length,
      parciais: parciais.length,
      incompativeis,
      duplicadas,
      coleta,
      ultimaColeta: ultima,
      atualizacaoAgendada,
    },
    avisos,
  };
}
