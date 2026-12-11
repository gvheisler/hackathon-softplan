import { detectarCategoria, normalizarTexto, posicaoCategoria, type Categoria } from "./spec.ts";

/**
 * Decide se um item do PNCP é um computador (e de qual categoria) ou ruído:
 * acessório, peça, serviço, móvel, ou item que só cita "computador" no meio da descrição.
 */

const RX_RUIDO =
  /\b(mochila|bolsa|maleta|case|capa|pelicula|carregador|fonte|adaptador|cabo|suporte|base|dock|docking|cooler|mouse|teclado|bateria|cadeado|trava|hub|tela de reposicao|memoria|modulo|ssd|hd externo|disco|projetor|impressora|monitor|carrinho|armario|gabinete de recarga|estacao de recarga|locacao|aluguel|manutencao|conserto|reparo|servico|servicos|assistencia|garantia|licenca|software|tablet|mesa|cadeira|bancada|estabilizador|nobreak|no-break|rack|placa|processador|kit de|lousa|tela interativa|painel|totem|curso|treinamento|peca|pecas|toner|cartucho|webcam|headset|fone|caixa de som|switch|roteador|scanner|leitor)\b/;

/** Faixa de valor unitário plausível por categoria; fora dela é peça, serviço ou erro de cadastro. */
export const FAIXA_VALOR: Record<Categoria, [min: number, max: number]> = {
  notebook: [1200, 60000],
  desktop: [1500, 60000],
  all_in_one: [2000, 40000],
  chromebook: [800, 12000],
};

export interface Classificacao {
  categoria: Categoria | null;
  /** Vazio quando o item é um preço aproveitável. */
  motivo: string;
}

export function classificarItem(descricao: string, valorUnitario: number): Classificacao {
  // O "nome" do item são os primeiros ~70 caracteres; "compatível com notebook" no meio da spec de outro item não conta.
  const d = normalizarTexto(descricao).replace(/^[\d.\s-]+/, "");
  const cabeca = d.slice(0, 70);
  const categoria = detectarCategoria(cabeca);
  if (!categoria)
    return {
      categoria: null,
      motivo: detectarCategoria(d) ? "computador_so_citado_na_descricao" : "nao_e_computador",
    };

  // "Notebook com mouse e mochila" é kit, não acessório: só descarta se o ruído vier ANTES da categoria.
  const ruido = cabeca.match(RX_RUIDO);
  if (ruido && (ruido.index ?? 0) < posicaoCategoria(cabeca))
    return { categoria, motivo: `acessorio_ou_servico:${ruido[0]}` };

  if (!(valorUnitario > 0)) return { categoria, motivo: "sem_valor_homologado" };
  const [min, max] = FAIXA_VALOR[categoria];
  if (valorUnitario < min) return { categoria, motivo: `valor_incompativel_<${min}` };
  if (valorUnitario > max) return { categoria, motivo: `valor_incompativel_>${max}` };
  return { categoria, motivo: "" };
}
