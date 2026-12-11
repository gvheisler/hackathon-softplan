import { NextResponse, type NextRequest } from "next/server";

import type { MensagemRevisao, RespostaRevisao } from "@/lib/revisar/types";

/** O agente faz até 8 chamadas ao Claude por pergunta. */
export const maxDuration = 120;
const PRAZO_MS = 115_000;

const MAX_MENSAGENS = 40;
const MAX_CHARS = 4000;

interface Corpo {
  pergunta?: unknown;
  historico?: MensagemRevisao[];
}

const erro = (mensagem: string, status: number) =>
  NextResponse.json({ erro: mensagem }, { status });

/**
 * POST /api/revisar  { pergunta, historico: [{ role, text }] }
 * Repassa ao serviço Python do agente Revisa Preço (REVISA_PRECO_URL + /responder)
 * e devolve a resposta dele (RespostaRevisao) com o mesmo status.
 * 503 quando REVISA_PRECO_URL não está definido.
 */
export async function POST(request: NextRequest) {
  const base = process.env.REVISA_PRECO_URL?.trim().replace(/\/+$/, "");
  if (!base)
    return erro(
      "O agente de revisão não está rodando. Veja as linhas [agente] no terminal do npm run dev (normalmente falta Python 3.11+).",
      503,
    );

  let corpo: Corpo;
  try {
    corpo = (await request.json()) as Corpo;
  } catch {
    return erro("JSON inválido.", 400);
  }
  const pergunta = typeof corpo.pergunta === "string" ? corpo.pergunta.trim() : "";
  if (!pergunta) return erro("Escreva a pergunta.", 400);

  const historico = (Array.isArray(corpo.historico) ? corpo.historico : [])
    .filter(
      (m) =>
        (m?.role === "user" || m?.role === "assistant") &&
        typeof m.text === "string" &&
        m.text.trim(),
    )
    .slice(-MAX_MENSAGENS)
    .map((m) => ({ role: m.role, content: m.text.slice(0, MAX_CHARS) }));

  const headers: Record<string, string> = { "content-type": "application/json" };
  const token = process.env.REVISA_PRECO_TOKEN?.trim();
  if (token) headers.authorization = `Bearer ${token}`;

  let r: Response;
  try {
    r = await fetch(`${base}/responder`, {
      method: "POST",
      headers,
      body: JSON.stringify({ pergunta: pergunta.slice(0, MAX_CHARS), historico }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(PRAZO_MS)]),
      cache: "no-store",
    });
  } catch (e) {
    if (request.signal.aborted) return erro("Requisição cancelada.", 499);
    console.error("[api/revisar]", e);
    const tempo = e instanceof DOMException && e.name === "TimeoutError";
    return erro(
      tempo
        ? "O serviço de revisão demorou demais para responder."
        : "Não consegui falar com o serviço de revisão.",
      tempo ? 504 : 502,
    );
  }

  if (r.status === 401) {
    console.error("[api/revisar] token recusado pelo serviço (REVISA_PRECO_TOKEN)");
    return erro("O serviço de revisão recusou a credencial do painel.", 502);
  }
  if (r.status === 422) return erro("Pergunta ou histórico em formato inválido.", 400);

  const json = (await r.json().catch(() => null)) as RespostaRevisao | null;
  if (!json || typeof json.texto !== "string")
    return erro(`Resposta inesperada do serviço de revisão (HTTP ${r.status}).`, 502);
  return NextResponse.json(json, { status: r.status });
}
