import type { EventoChat, MensagemChat } from "@/server/chat/run";
import type { ContextoTela } from "@/server/chat/tools";
import type { ResultadoPesquisa } from "@/server/pesquisa";

import type { ResearchDataset } from "./datasets";

/** Cliente das rotas reais (/api/pesquisa e /api/chat). Só tipos vêm do servidor. */

export type RespostaPesquisa =
  | { ok: true; dataset: ResearchDataset; avisos: string[] }
  | { ok: false; motivo: "consulta_invalida"; mensagem: string }
  | { ok: false; motivo: "falha"; mensagem: string };

export async function pesquisar(consulta: string, signal?: AbortSignal): Promise<RespostaPesquisa> {
  try {
    const r = await fetch(`/api/pesquisa?q=${encodeURIComponent(consulta)}`, { signal });
    const json = await r.json();
    if (r.status === 422) return { ok: false, motivo: "consulta_invalida", mensagem: json.erro };
    if (!r.ok) return { ok: false, motivo: "falha", mensagem: json.erro ?? `HTTP ${r.status}` };
    const p = json as ResultadoPesquisa;
    return {
      ok: true,
      avisos: p.avisos,
      dataset: {
        id: `pncp:${consulta}`,
        keywords: [],
        titulo: p.titulo,
        sinonimos: p.sinonimos,
        unidade: p.unidade,
        contratacoesEncontradas: p.contratacoesEncontradas,
        fontes: p.fontes,
      },
    };
  } catch (e) {
    if (signal?.aborted) throw e;
    return { ok: false, motivo: "falha", mensagem: (e as Error).message };
  }
}

/**
 * Conversa com /api/chat lendo o NDJSON conforme chega.
 * Devolve "indisponivel" quando o servidor não tem chave (o front usa o assistente simulado).
 */
export async function conversar(
  messages: MensagemChat[],
  contexto: ContextoTela,
  onEvento: (ev: EventoChat) => void,
  signal?: AbortSignal,
): Promise<"ok" | "indisponivel"> {
  const r = await fetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages, contexto }),
    signal,
  });
  if (r.status === 503) return "indisponivel";
  if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);

  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const linhas = buffer.split("\n");
    buffer = linhas.pop() ?? "";
    for (const linha of linhas) if (linha.trim()) onEvento(JSON.parse(linha) as EventoChat);
  }
  if (buffer.trim()) onEvento(JSON.parse(buffer) as EventoChat);
  return "ok";
}
