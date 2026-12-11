import type { ComputerSpec } from "../core/spec.ts";

/** Um resultado (preço homologado) de item de contratação do PNCP, já normalizado. */
export interface PrecoRegistro {
  /** `cnpj-ano-sequencial-numeroItem-sequencialResultado` */
  id: string;
  descricao: string;
  infoComplementar: string | null;
  orgao: string;
  unidadeOrgao: string | null;
  uf: string | null;
  municipio: string | null;
  fornecedor: string | null;
  cnpjFornecedor: string | null;
  unidadeMedida: string;
  quantidade: number | null;
  valorEstimado: number | null;
  valorUnitario: number;
  /** Data do resultado/homologação (YYYY-MM-DD). */
  dataResultado: string | null;
  dataPublicacao: string | null;
  link: string;
  apiResultado: string | null;
}

export interface PrecoArmazenado extends PrecoRegistro, ComputerSpec {
  status: "valido" | "descartado";
  motivoDescarte: string | null;
  origem: "seed" | "pncp";
  coletadoEm: string;
}

/** Uma contratação (compra) encontrada na busca do PNCP. */
export interface CompraPncp {
  cnpj: string;
  ano: number;
  sequencial: number;
  orgao: string;
  unidadeOrgao: string | null;
  uf: string | null;
  municipio: string | null;
  dataPublicacao: string | null;
  temResultado: boolean;
  cancelada: boolean;
}

export interface ItemPncp {
  numeroItem: number;
  descricao: string;
  informacaoComplementar?: string | null;
  materialOuServico?: string | null;
  unidadeMedida?: string | null;
  quantidade?: number | null;
  valorUnitarioEstimado?: number | null;
  temResultado?: boolean;
}

export interface ResultadoPncp {
  sequencialResultado?: number;
  valorUnitarioHomologado?: number | null;
  quantidadeHomologada?: number | null;
  dataResultado?: string | null;
  dataInclusao?: string | null;
  nomeRazaoSocialFornecedor?: string | null;
  niFornecedor?: string | null;
  situacaoCompraItemResultadoNome?: string | null;
}

/** Porta para o PNCP: live (HTTP) em produção, fixture nos testes. */
export interface PncpSource {
  buscarCompras(termo: string, pagina: number, signal?: AbortSignal): Promise<CompraPncp[]>;
  itens(compra: CompraPncp, signal?: AbortSignal): Promise<ItemPncp[]>;
  resultados(
    compra: CompraPncp,
    numeroItem: number,
    signal?: AbortSignal,
  ): Promise<ResultadoPncp[]>;
}
