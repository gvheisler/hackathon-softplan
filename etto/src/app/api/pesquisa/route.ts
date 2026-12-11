import { after, NextResponse, type NextRequest } from "next/server";

import { baseLocal, ConsultaInvalidaError, pesquisarPrecos, pncpLive } from "@/server";

/** Busca local é instantânea; o teto cobre a coleta sob demanda no PNCP (prazo de 20 s). */
export const maxDuration = 60;

/**
 * GET /api/pesquisa?q=notebook i5 16gb ssd 512
 * `offline=1` responde só com a base local (sem ir ao PNCP).
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 3 || q.length > 300)
    return NextResponse.json(
      { erro: "Informe o produto em `q` (3 a 300 caracteres)." },
      { status: 400 },
    );

  try {
    const resultado = await pesquisarPrecos(q, {
      db: baseLocal(),
      fonte: pncpLive,
      coletarSobDemanda: request.nextUrl.searchParams.get("offline") !== "1",
      emSegundoPlano: (tarefa) => after(tarefa),
    });
    return NextResponse.json(resultado);
  } catch (e) {
    if (e instanceof ConsultaInvalidaError)
      return NextResponse.json({ erro: e.message, spec: e.spec }, { status: 422 });
    console.error("[api/pesquisa]", e);
    return NextResponse.json({ erro: "Falha ao pesquisar preços." }, { status: 500 });
  }
}
