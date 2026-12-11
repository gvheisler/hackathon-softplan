/**
 * Refresh da base local a partir do PNCP (mesma rotina do cron e da busca sob demanda).
 * Uso: npm run coleta -- [--categoria desktop] [--paginas 20] [--prazo-min 10] [--reprocessar-dias 7]
 */
import { parseArgs } from "node:util";

import { TERMOS, coletar } from "../src/server/coleta.ts";
import { abrirDb, caminhoPadraoDb } from "../src/server/db.ts";
import { pncpLive } from "../src/server/pncp/live.ts";
import { garantirSeed } from "../src/server/seed.ts";
import type { Categoria } from "../src/core/spec.ts";

const { values } = parseArgs({
  options: {
    categoria: { type: "string" },
    paginas: { type: "string", default: "20" },
    "prazo-min": { type: "string", default: "10" },
    "reprocessar-dias": { type: "string", default: "7" },
  },
});

const categorias = (Object.keys(TERMOS) as Categoria[]).filter(
  (c) => !values.categoria || c === values.categoria,
);
if (!categorias.length) {
  console.error(`Categoria inválida. Use: ${Object.keys(TERMOS).join(", ")}`);
  process.exit(1);
}

const db = abrirDb();
console.log(`Base: ${caminhoPadraoDb()} (seed: +${garantirSeed(db)} preços)`);
for (const categoria of categorias) {
  const r = await coletar(db, pncpLive, {
    categoria,
    gatilho: "periodica",
    prazoMs: Number(values["prazo-min"]) * 60_000,
    maxPaginasPorTermo: Number(values.paginas),
    reprocessarAposDias: Number(values["reprocessar-dias"]),
    log: (m) => console.log(`[${categoria}] ${m}`),
  });
  console.log(`[${categoria}]`, r);
}
db.close();
