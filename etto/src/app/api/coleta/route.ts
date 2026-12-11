import { timingSafeEqual } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import type { Categoria } from "@/core/spec";
import { baseLocal, coletar, pncpLive, TERMOS } from "@/server";

export const maxDuration = 300;

function autorizado(request: NextRequest): boolean {
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return false;
  const recebido = Buffer.from(request.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${segredo}`);
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}

/**
 * Refresh periódico incremental da base (ex.: Vercel Cron diário com `CRON_SECRET`).
 * GET /api/coleta?categoria=desktop  (sem categoria: todas)
 */
export async function GET(request: NextRequest) {
  if (!autorizado(request)) return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });

  const pedida = request.nextUrl.searchParams.get("categoria");
  const categorias = (Object.keys(TERMOS) as Categoria[]).filter((c) => !pedida || c === pedida);
  if (!categorias.length)
    return NextResponse.json({ erro: "Categoria inválida." }, { status: 400 });

  const db = baseLocal();
  const prazoMs = Math.floor((maxDuration * 1000 * 0.9) / categorias.length);
  const resumos = [];
  for (const categoria of categorias)
    resumos.push(
      await coletar(db, pncpLive, {
        categoria,
        gatilho: "periodica",
        prazoMs,
        maxPaginasPorTermo: 10,
      }),
    );
  return NextResponse.json({ resumos });
}
