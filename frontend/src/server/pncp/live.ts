import type { CompraPncp, ItemPncp, PncpSource, ResultadoPncp } from "../types.ts";

/**
 * Cliente HTTP do PNCP (APIs públicas, sem autenticação).
 * - /api/search: busca textual de contratações (o mesmo do portal), ordenada por data.
 * - /api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/itens[/{n}/resultados]
 * O PNCP derruba conexão com frequência (resposta vazia, 5xx, 429): retry com backoff é obrigatório.
 */

const BASE = process.env.PNCP_BASE_URL ?? "https://pncp.gov.br";
const TENTATIVAS = 4;
const TIMEOUT_MS = 12_000;

const esperar = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), reject(signal.reason)), {
      once: true,
    });
  });

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  let ultimoErro: unknown;
  for (let t = 0; t < TENTATIVAS; t++) {
    signal?.throwIfAborted();
    try {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      const r = await fetch(url, {
        headers: { accept: "application/json", "user-agent": "precocerto/0.1" },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        cache: "no-store",
      });
      if (r.status === 204 || r.status === 404) return null;
      if (r.status === 429 || r.status >= 500) throw new Error(`HTTP ${r.status}`);
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
      const txt = await r.text();
      return txt ? (JSON.parse(txt) as T) : null;
    } catch (e) {
      if (signal?.aborted) throw e;
      ultimoErro = e;
      await esperar(500 * 2 ** t + Math.random() * 250, signal);
    }
  }
  throw new Error(
    `PNCP indisponível: ${url} (${String((ultimoErro as Error)?.message ?? ultimoErro)})`,
  );
}

interface ItemBusca {
  item_url?: string;
  orgao_cnpj?: string;
  ano?: string;
  numero_sequencial?: string;
  orgao_nome?: string;
  unidade_nome?: string;
  uf?: string;
  municipio_nome?: string;
  data_publicacao_pncp?: string;
  tem_resultado?: boolean;
  cancelado?: boolean;
}

export function compraDaBusca(it: ItemBusca): CompraPncp | null {
  const m = (it.item_url ?? "").match(/\/compras\/(\d{14})\/(\d{4})\/(\d+)/);
  const cnpj = it.orgao_cnpj ?? m?.[1];
  const ano = Number(it.ano ?? m?.[2]);
  const sequencial = Number(it.numero_sequencial ?? m?.[3]);
  if (!cnpj || !ano || !sequencial) return null;
  return {
    cnpj,
    ano,
    sequencial,
    orgao: it.orgao_nome ?? "",
    unidadeOrgao: it.unidade_nome ?? null,
    uf: it.uf ?? null,
    municipio: it.municipio_nome ?? null,
    dataPublicacao: it.data_publicacao_pncp?.slice(0, 10) ?? null,
    temResultado: it.tem_resultado !== false,
    cancelada: Boolean(it.cancelado),
  };
}

const urlCompra = (c: CompraPncp) =>
  `${BASE}/api/pncp/v1/orgaos/${c.cnpj}/compras/${c.ano}/${c.sequencial}`;

export const pncpLive: PncpSource = {
  async buscarCompras(termo, pagina, signal) {
    const q = new URLSearchParams({
      q: termo,
      tipos_documento: "edital",
      ordenacao: "-data",
      status: "todos",
      pagina: String(pagina),
      tam_pagina: "100",
    });
    const res = await getJson<{ items?: ItemBusca[] }>(`${BASE}/api/search/?${q}`, signal);
    return (res?.items ?? []).map(compraDaBusca).filter((c): c is CompraPncp => c !== null);
  },

  async itens(compra, signal) {
    const todos: ItemPncp[] = [];
    for (let p = 1; p <= 10; p++) {
      const r = await getJson<ItemPncp[] | { data?: ItemPncp[] }>(
        `${urlCompra(compra)}/itens?pagina=${p}&tamanhoPagina=500`,
        signal,
      );
      const lote = Array.isArray(r) ? r : (r?.data ?? []);
      todos.push(...lote);
      if (lote.length < 500) break;
    }
    return todos;
  },

  async resultados(compra, numeroItem, signal) {
    const r = await getJson<ResultadoPncp[]>(
      `${urlCompra(compra)}/itens/${numeroItem}/resultados`,
      signal,
    );
    return Array.isArray(r) ? r : [];
  },
};

export const linkCompra = (c: CompraPncp) =>
  `https://pncp.gov.br/app/editais/${c.cnpj}/${c.ano}/${c.sequencial}`;
export const apiResultado = (c: CompraPncp, n: number) => `${urlCompra(c)}/itens/${n}/resultados`;
