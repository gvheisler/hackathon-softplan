import type { MensagemRevisao, RespostaRevisao } from "./types";

export type ResultadoRevisao =
  | { ok: true; resposta: RespostaRevisao }
  /** `resposta` vem quando o agente respondeu com erro (LLM fora, sem chave etc.). */
  | { ok: false; mensagem: string; resposta?: RespostaRevisao };

/** Cliente da rota /api/revisar (agente Python Revisa Preço). */
export async function revisar(
  pergunta: string,
  historico: MensagemRevisao[],
  signal?: AbortSignal,
): Promise<ResultadoRevisao> {
  try {
    const r = await fetch("/api/revisar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pergunta, historico }),
      signal,
    });
    const json = await r.json().catch(() => null);
    if (json && typeof json.texto === "string") {
      const resposta = json as RespostaRevisao;
      return r.ok ? { ok: true, resposta } : { ok: false, mensagem: resposta.texto, resposta };
    }
    return { ok: false, mensagem: json?.erro ?? `HTTP ${r.status}` };
  } catch (e) {
    if (signal?.aborted) throw e;
    return { ok: false, mensagem: "Não consegui falar com o serviço de revisão." };
  }
}

/**
 * Lê o preço digitado em formato brasileiro ("4.500", "4.500,00", "R$ 4500,5").
 * Devolve null se não for um número maior que zero.
 */
export function lerPreco(texto: string): number | null {
  let s = texto.replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const brl = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Pergunta no formato que o agente já entende: "notebook i5 8GB SSD 256GB, R$ 4.500,00". */
export function montarPergunta(item: string, preco: number | null): string {
  const i = item.trim();
  return preco === null ? i : `${i}, R$ ${brl.format(preco)}`;
}
