import fs from "node:fs";
import path from "node:path";

import Anthropic from "@anthropic-ai/sdk";

import { executarTool, TOOLS, type AcaoTela, type ContextoTela, type ToolDeps } from "./tools.ts";
import type { ResultadoPesquisa } from "../pesquisa.ts";

/**
 * Loop de tool use com streaming (manual, para emitir texto e ações conforme chegam).
 * Stateless: o front manda o histórico em texto a cada POST.
 */

export const MODELO_PADRAO = "claude-sonnet-5-5";
const MAX_ITERACOES = 8;
const MAX_RETENTATIVAS_TURNO = 2;

type Esforco = "low" | "medium" | "high" | "xhigh" | "max";
const ESFORCOS: Esforco[] = ["low", "medium", "high", "xhigh", "max"];

export interface MensagemChat {
  role: "user" | "assistant";
  text: string;
}

/** Eventos NDJSON enviados ao front, um por linha. */
export type EventoChat =
  | { type: "text"; delta: string }
  | { type: "tool"; name: string }
  | { type: "action"; action: AcaoTela }
  | { type: "pesquisa"; resultado: ResultadoPesquisa }
  | { type: "done"; stopReason: string | null }
  | { type: "error"; message: string };

const ARQUIVO_PROMPT = path.join(process.cwd(), "prompts", "system.md");

/** Lido a cada request (edição sem restart); comentários HTML são notas para a equipe, não vão ao modelo. */
export function carregarSystemPrompt(): string {
  const bruto = fs.readFileSync(ARQUIVO_PROMPT, "utf8");
  return bruto.replace(/<!--[\s\S]*?-->/g, "").trim();
}

function blocoContexto(ctx: ContextoTela): string {
  const n = Object.keys(ctx.exclusoes ?? {}).length;
  return ctx.consulta
    ? `<contexto_tela>Pesquisa aberta: "${ctx.consulta}". Exclusões do servidor ativas: ${n}.</contexto_tela>`
    : "<contexto_tela>Nenhuma pesquisa aberta.</contexto_tela>";
}

export async function* conversar(
  historico: MensagemChat[],
  deps: ToolDeps,
  client = new Anthropic(),
  signal?: AbortSignal,
): AsyncGenerator<EventoChat> {
  const model = process.env.ANTHROPIC_MODEL || MODELO_PADRAO;
  const esforco = ESFORCOS.find((e) => e === process.env.ANTHROPIC_EFFORT) ?? "medium";
  const system = carregarSystemPrompt();

  const ultima = historico.length - 1;
  const messages: Anthropic.Beta.BetaMessageParam[] = historico.map((m, i) =>
    i === ultima && m.role === "user"
      ? {
          role: "user",
          content: [
            { type: "text", text: blocoContexto(deps.contexto) },
            { type: "text", text: m.text },
          ],
        }
      : { role: m.role, content: m.text },
  );

  let retentativas = 0;
  for (let iteracao = 0; iteracao < MAX_ITERACOES; iteracao++) {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: 16000,
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        tools: TOOLS,
        messages,
        output_config: { effort: esforco },
        // Recusa de classificador de segurança é refeita no modelo de fallback do próprio servidor.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal },
    );

    let mensagem: Anthropic.Beta.BetaMessage;
    try {
      // Texto sai conforme chega; o await fica no loop de eventos do stream.
      for await (const ev of stream) {
        if (ev.type === "content_block_delta" && ev.delta.type === "text_delta")
          yield { type: "text", delta: ev.delta.text };
      }
      mensagem = await stream.finalMessage();
      retentativas = 0;
    } catch (e) {
      // Erro da API sobe; JSON de tool input ilegível ou conexão caída: refaz o turno.
      if (
        e instanceof Anthropic.APIError ||
        signal?.aborted ||
        retentativas++ >= MAX_RETENTATIVAS_TURNO
      )
        throw e;
      iteracao--;
      continue;
    }

    const usos = mensagem.content.filter(
      (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
    );
    if (mensagem.stop_reason === "refusal" || !usos.length) {
      yield { type: "done", stopReason: mensagem.stop_reason };
      return;
    }
    if (mensagem.stop_reason === "max_tokens") {
      yield { type: "error", message: "Resposta cortada no limite de tokens." };
      return;
    }
    if (mensagem.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: mensagem.content });
      continue;
    }

    messages.push({ role: "assistant", content: mensagem.content });
    const resultados: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    // Em série: ações na tela mudam o contexto que a tool seguinte lê.
    for (const uso of usos) {
      yield { type: "tool", name: uso.name };
      try {
        const entrada = (uso.input && typeof uso.input === "object" ? uso.input : {}) as Record<
          string,
          unknown
        >;
        const saida = await executarTool(uso.name, entrada, deps);
        if (saida.acao) yield { type: "action", action: saida.acao };
        if (saida.pesquisa) yield { type: "pesquisa", resultado: saida.pesquisa };
        resultados.push({
          type: "tool_result",
          tool_use_id: uso.id,
          content: JSON.stringify(saida.conteudo),
          is_error: saida.erro || undefined,
        });
      } catch (e) {
        resultados.push({
          type: "tool_result",
          tool_use_id: uso.id,
          content: JSON.stringify({ erro: (e as Error).message }),
          is_error: true,
        });
      }
    }
    messages.push({ role: "user", content: resultados });
  }
  yield { type: "error", message: "Limite de passos do assistente atingido." };
}
