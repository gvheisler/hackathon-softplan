import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";

import { contarPrecos, enriquecer, salvarPrecos } from "./repositorio.ts";
import type { PrecoRegistro } from "./types.ts";

/**
 * Base inicial versionada no repo: notebooks/chromebooks reais do PNCP coletados em 2026-12-11.
 * Só os campos brutos; spec e classificação são recalculadas na carga pelo parser atual.
 */
/** Caminho estático (o file tracing do Next inclui só este arquivo no deploy). */
function lerSeedPadrao(): Buffer | null {
  const arquivo = path.join(process.cwd(), "data", "seed", "precos-pncp.json.gz");
  return fs.existsSync(arquivo) ? fs.readFileSync(arquivo) : null;
}

/** `conteudo`: o arquivo do seed (gzip ou JSON puro). */
export function carregarSeed(db: DatabaseSync, conteudo: Buffer | null = lerSeedPadrao()): number {
  if (!conteudo) return 0;
  const gzip = conteudo[0] === 0x1f && conteudo[1] === 0x8b;
  const json = JSON.parse((gzip ? gunzipSync(conteudo) : conteudo).toString("utf8")) as {
    geradoEm: string;
    precos: PrecoRegistro[];
  };
  const coletadoEm = `${json.geradoEm}T00:00:00.000Z`;
  return salvarPrecos(
    db,
    json.precos.map((p) => enriquecer(p, "seed", coletadoEm)),
  );
}

/** Carrega o seed só quando a base está vazia (primeira subida). */
export function garantirSeed(db: DatabaseSync): number {
  return contarPrecos(db) === 0 ? carregarSeed(db) : 0;
}
