import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";

import { baseLocal, pncpLive } from "@/server";
import { conversar, type MensagemChat } from "@/server/chat/run";
import type { ContextoTela } from "@/server/chat/tools";

export const maxDuration = 120;

const MAX_MENSAGENS = 40;
const MAX_CHARS = 4000;

interface Corpo {
  messages?: MensagemChat[];
  contexto?: ContextoTela;
}

/**
 * POST /api/chat  { messages: [{ role, text }], contexto: { consulta, exclusoes } }
 * Resposta: NDJSON (application/x-ndjson), um EventoChat por linha.
 * 503 quando não há chave da Anthropic: o front mostra como configurar.
 */
export async function POST(request: NextRequest) {
  // LLM_API_KEY é o nome usado pelo agente Python (revisa-preco/.env); vale para os dois.
  if (!process.env.ANTHROPIC_API_KEY && process.env.LLM_API_KEY)
    process.env.ANTHROPIC_API_KEY = process.env.LLM_API_KEY;
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN)
    return NextResponse.json({ erro: "Chat sem credencial da Anthropic." }, { status: 503 });

  let corpo: Corpo;
  try {
    corpo = (await request.json()) as Corpo;
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }
  const mensagens = (corpo.messages ?? [])
    .filter(
      (m) =>
        (m.role === "user" || m.role === "assistant") &&
        typeof m.text === "string" &&
        m.text.trim(),
    )
    .slice(-MAX_MENSAGENS)
    .map((m) => ({ role: m.role, text: m.text.slice(0, MAX_CHARS) }));
  // A API exige começar por user.
  while (mensagens.length && mensagens[0].role !== "user") mensagens.shift();
  if (!mensagens.length || mensagens[mensagens.length - 1].role !== "user")
    return NextResponse.json({ erro: "A última mensagem deve ser do usuário." }, { status: 400 });

  const contexto: ContextoTela = {
    consulta:
      typeof corpo.contexto?.consulta === "string"
        ? corpo.contexto.consulta.slice(0, 300)
        : undefined,
    exclusoes:
      corpo.contexto?.exclusoes && typeof corpo.contexto.exclusoes === "object"
        ? corpo.contexto.exclusoes
        : {},
  };

  const encoder = new TextEncoder();
  const corpoResposta = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enviar = (ev: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(ev)}\n`));
      try {
        for await (const ev of conversar(
          mensagens,
          { db: baseLocal(), fonte: pncpLive, contexto },
          undefined,
          request.signal,
        ))
          enviar(ev);
      } catch (e) {
        if (!request.signal.aborted) {
          console.error("[api/chat]", e);
          const message =
            e instanceof Anthropic.RateLimitError
              ? "Muitas requisições ao modelo agora; tente em instantes."
              : e instanceof Anthropic.APIError
                ? `Falha na API do modelo (${e.status ?? "rede"}).`
                : "Falha no assistente.";
          enviar({ type: "error", message });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(corpoResposta, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
