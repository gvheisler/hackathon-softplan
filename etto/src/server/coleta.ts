import type { DatabaseSync } from "node:sqlite";

import { inicioDaJanela } from "../core/janela.ts";
import { detectarCategoria, normalizarTexto, type Categoria } from "../core/spec.ts";
import { apiResultado, linkCompra } from "./pncp/live.ts";
import {
  compraProcessadaDesde,
  enriquecer,
  marcarCompra,
  registrarColeta,
  salvarPrecos,
} from "./repositorio.ts";
import type { CompraPncp, PncpSource, PrecoArmazenado } from "./types.ts";

/**
 * Coleta incremental do PNCP: busca contratações por termo (mais recentes primeiro),
 * varre os itens, pega os resultados dos itens que são computador e grava na base.
 * Usada tanto sob demanda (cache-aside, com prazo curto) quanto no refresh periódico.
 */

/** A busca do PNCP é por relevância textual no objeto da compra; termos amplos por categoria. */
export const TERMOS: Record<Categoria, string[]> = {
  notebook: ["notebook", "computador portátil"],
  desktop: ["microcomputador", "computador desktop"],
  all_in_one: ["computador all in one"],
  chromebook: ["chromebook"],
};

export interface OpcoesColeta {
  categoria: Categoria;
  gatilho: "sob_demanda" | "periodica";
  hoje?: Date;
  /** Prazo total; ao estourar, para e mantém o que já gravou. */
  prazoMs?: number;
  maxPaginasPorTermo?: number;
  /** Compra varrida há menos que isso é pulada (resultado pode sair depois do edital). */
  reprocessarAposDias?: number;
  concorrencia?: number;
  log?: (msg: string) => void;
}

export interface ResumoColeta {
  categoria: Categoria;
  comprasVarridas: number;
  precosNovos: number;
  interrompida: boolean;
  erro: string | null;
}

async function emLotes<T>(
  itens: T[],
  n: number,
  fn: (item: T) => Promise<void>,
  signal: AbortSignal,
) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, itens.length) }, async () => {
      while (i < itens.length && !signal.aborted) await fn(itens[i++]);
    }),
  );
}

const RX_CANCELADO = /cancelad|fracassad|desert|anulad|revogad/i;

async function processarCompra(
  db: DatabaseSync,
  fonte: PncpSource,
  compra: CompraPncp,
  agora: string,
  signal: AbortSignal,
): Promise<number> {
  const itens = await fonte.itens(compra, signal);
  const alvo = itens.filter(
    (i) =>
      i.materialOuServico !== "S" &&
      i.temResultado !== false &&
      detectarCategoria(normalizarTexto(i.descricao ?? "").slice(0, 70)) !== null,
  );
  const precos: PrecoArmazenado[] = [];
  for (const item of alvo) {
    const resultados = await fonte.resultados(compra, item.numeroItem, signal);
    for (const r of resultados) {
      const situacao = r.situacaoCompraItemResultadoNome ?? "";
      precos.push(
        enriquecer(
          {
            id: `${compra.cnpj}-${compra.ano}-${compra.sequencial}-${item.numeroItem}-${r.sequencialResultado ?? 1}`,
            descricao: item.descricao ?? "",
            infoComplementar: item.informacaoComplementar ?? null,
            orgao: compra.orgao,
            unidadeOrgao: compra.unidadeOrgao,
            uf: compra.uf,
            municipio: compra.municipio,
            fornecedor: r.nomeRazaoSocialFornecedor ?? null,
            cnpjFornecedor: r.niFornecedor ?? null,
            unidadeMedida: item.unidadeMedida ?? "UN",
            quantidade: Number(r.quantidadeHomologada ?? item.quantidade ?? 0) || null,
            valorEstimado: item.valorUnitarioEstimado ?? null,
            valorUnitario: Number(r.valorUnitarioHomologado ?? 0),
            dataResultado: (r.dataResultado ?? r.dataInclusao ?? "").slice(0, 10) || null,
            dataPublicacao: compra.dataPublicacao,
            link: linkCompra(compra),
            apiResultado: apiResultado(compra, item.numeroItem),
          },
          "pncp",
          agora,
          RX_CANCELADO.test(situacao) ? `resultado_${normalizarTexto(situacao)}` : "",
        ),
      );
    }
  }
  const novos = salvarPrecos(db, precos);
  marcarCompra(db, `${compra.cnpj}/${compra.ano}/${compra.sequencial}`, agora, alvo.length);
  return novos;
}

export async function coletar(
  db: DatabaseSync,
  fonte: PncpSource,
  opcoes: OpcoesColeta,
): Promise<ResumoColeta> {
  const {
    categoria,
    gatilho,
    hoje = new Date(),
    prazoMs = 20_000,
    maxPaginasPorTermo = 3,
    reprocessarAposDias = 7,
    concorrencia = 6,
    log = () => {},
  } = opcoes;
  const iniciadaEm = new Date().toISOString();
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(new Error("prazo da coleta esgotado")), prazoMs);
  const { signal } = controle;

  // Edital publicado até 6 meses antes da janela ainda pode ter resultado dentro dela.
  const corte = new Date(hoje);
  corte.setUTCMonth(corte.getUTCMonth() - 6);
  const corteBusca = inicioDaJanela(corte);
  const limiteReprocesso = new Date(
    hoje.getTime() - reprocessarAposDias * 86_400_000,
  ).toISOString();

  const resumo: ResumoColeta = {
    categoria,
    comprasVarridas: 0,
    precosNovos: 0,
    interrompida: false,
    erro: null,
  };
  const vistas = new Set<string>();
  const falhasBusca: string[] = [];
  try {
    termos: for (const termo of TERMOS[categoria]) {
      for (let pagina = 1; pagina <= maxPaginasPorTermo; pagina++) {
        if (signal.aborted) break termos;
        let compras: CompraPncp[];
        try {
          compras = await fonte.buscarCompras(termo, pagina, signal);
        } catch (e) {
          if (signal.aborted) break termos;
          // Busca do PNCP instável: perde só o resto deste termo, segue para o próximo.
          falhasBusca.push((e as Error).message);
          log(`busca "${termo}" pág. ${pagina} falhou: ${(e as Error).message}`);
          break;
        }
        if (!compras.length) break;
        const fila = compras.filter((c) => {
          const chave = `${c.cnpj}/${c.ano}/${c.sequencial}`;
          if (vistas.has(chave) || c.cancelada || !c.temResultado) return false;
          if (c.dataPublicacao && c.dataPublicacao < corteBusca) return false;
          vistas.add(chave);
          const desde = compraProcessadaDesde(db, chave);
          return !desde || desde < limiteReprocesso;
        });
        await emLotes(
          fila,
          concorrencia,
          async (c) => {
            try {
              resumo.precosNovos += await processarCompra(db, fonte, c, iniciadaEm, signal);
              resumo.comprasVarridas++;
            } catch (e) {
              if (!signal.aborted)
                log(`compra ${c.cnpj}/${c.ano}/${c.sequencial} falhou: ${(e as Error).message}`);
            }
          },
          signal,
        );
        log(
          `"${termo}" pág. ${pagina}: ${resumo.comprasVarridas} compras, ${resumo.precosNovos} preços novos`,
        );
        // Busca ordenada por data: página inteira fora da janela = acabou.
        if (compras.every((c) => c.dataPublicacao && c.dataPublicacao < corteBusca)) break;
      }
    }
  } catch (e) {
    if (!signal.aborted) resumo.erro = (e as Error).message;
  } finally {
    // Só é erro se nada foi varrido: falha parcial da busca não invalida o que entrou.
    if (!resumo.erro && falhasBusca.length && !resumo.comprasVarridas) resumo.erro = falhasBusca[0];
    clearTimeout(timer);
    resumo.interrompida = signal.aborted;
    registrarColeta(db, {
      gatilho,
      categoria,
      iniciadaEm,
      terminadaEm: new Date().toISOString(),
      comprasVarridas: resumo.comprasVarridas,
      precosNovos: resumo.precosNovos,
      interrompida: resumo.interrompida,
      erro: resumo.erro,
    });
  }
  return resumo;
}
