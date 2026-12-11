/**
 * Contrato do serviço Python `revisa-preco` (POST /responder, em revisa-preco/api.py).
 * Os nomes seguem o agente Python; nada aqui é recalculado no painel.
 */

export type StatusAvaliacao = "acima" | "abaixo" | "coerente" | "dados insuficientes";
export type NivelAvaliacao = "ok" | "revisar" | "alerta_forte" | null;

export interface EstatisticasRevisao {
  n: number;
  mediana?: number;
  media?: number;
  q1?: number;
  q3?: number;
  minimo?: number;
  maximo?: number;
  iqr?: number;
  limite_inferior?: number;
  limite_superior?: number;
  metodo_quartil?: string;
  outliers: Array<{
    id: string | null;
    valor_unitario: number;
    link: string | null;
    tipo: "acima" | "abaixo";
  }>;
}

export interface AvaliacaoRevisao {
  preco_referencia: number;
  n: number;
  status: StatusAvaliacao;
  nivel: NivelAvaliacao;
  mediana?: number;
  faixa?: [number, number];
  limites_iqr?: [number, number];
  diferenca_mediana_pct?: number | null;
  mensagem: string;
}

export interface AmostraRevisao {
  valor_unitario: number | null;
  orgao: string | null;
  municipio: string | null;
  uf: string | null;
  data_resultado: string | null;
  data: string | null;
  link: string | null;
  descricao: string | null;
}

export interface DashboardRevisao {
  escopo: "SC" | "nacional" | null;
  preco_referencia: number | null;
  estatisticas: EstatisticasRevisao | null;
  avaliacao: AvaliacaoRevisao | null;
  amostras: AmostraRevisao[];
}

export interface RespostaRevisao {
  texto: string;
  dashboard: DashboardRevisao | null;
  /** Links do PNCP e "fonte, referência: url" das normas citadas. */
  fontes: string[];
  ferramentas: string[];
  /** Valores em R$ do texto que não aparecem nas saídas das ferramentas. */
  numeros_nao_verificados: string[];
  erro: string | null;
}

/** Mensagem do histórico enviada pelo front à rota /api/revisar. */
export interface MensagemRevisao {
  role: "user" | "assistant";
  text: string;
}
