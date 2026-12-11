import type { DatabaseSync } from "node:sqlite";

import { db } from "./db.ts";
import { pncpLive } from "./pncp/live.ts";
import { garantirSeed } from "./seed.ts";

export { pesquisarPrecos, ConsultaInvalidaError, type ResultadoPesquisa } from "./pesquisa.ts";
export { coletar, TERMOS, type ResumoColeta } from "./coleta.ts";
export { pncpLive };

/** Base pronta para uso: abre o SQLite e carrega o seed na primeira subida. */
export function baseLocal(): DatabaseSync {
  const conn = db();
  garantirSeed(conn);
  return conn;
}
