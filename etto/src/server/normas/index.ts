import fs from "node:fs";
import path from "node:path";

import { IndiceNormas, type Resultado } from "./busca.ts";
import { htmlParaTexto, trechosDeDocumento, type FonteNorma, type Trecho } from "./texto.ts";

/**
 * Base de normas do chat: Lei 14.133/2021 (texto oficial do Planalto, por artigo)
 * + documentos da prefeitura em data/normas (decreto municipal, edital...).
 * Para incluir um documento: salve o .txt em data/normas e registre em fontes.json.
 */

export { IndiceNormas, type Resultado } from "./busca.ts";
export type { FonteNorma, Trecho } from "./texto.ts";

const PASTA = path.join(process.cwd(), "data", "normas");
const ID_LEI = "lei_14133";
const PRAZO_DOWNLOAD_MS = 15_000;
const INTERVALO_RETENTATIVA_MS = 10 * 60_000;

export function lerFontes(pasta = PASTA): FonteNorma[] {
  return JSON.parse(fs.readFileSync(path.join(pasta, "fontes.json"), "utf8")) as FonteNorma[];
}

function decodificar(bruto: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bruto);
  } catch {
    return new TextDecoder("windows-1252").decode(bruto);
  }
}

/** Baixa a Lei 14.133 do Planalto e devolve o texto a partir do art. 1º (revogados fora). */
export async function baixarLei(url: string, signal?: AbortSignal): Promise<string> {
  const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" }, signal });
  if (!r.ok) throw new Error(`Planalto respondeu ${r.status}`);
  const texto = htmlParaTexto(decodificar(await r.arrayBuffer()));
  const inicio = texto.search(/Art\. ?1º/);
  if (inicio < 0) throw new Error("texto da lei sem art. 1º");
  return texto.slice(inicio);
}

interface Base {
  fontes: FonteNorma[];
  indice: IndiceNormas;
  /** Fontes registradas sem arquivo (ex.: lei ainda não baixada). */
  ausentes: Set<string>;
  ultimaTentativaLei: number;
}

export function montarBase(fontes: FonteNorma[], pasta = PASTA): Base {
  const trechos: Trecho[] = [];
  const ausentes = new Set<string>();
  for (const f of fontes) {
    const arquivo = path.join(pasta, f.arquivo);
    if (!fs.existsSync(arquivo)) {
      ausentes.add(f.id);
      continue;
    }
    trechos.push(...trechosDeDocumento(f, fs.readFileSync(arquivo, "utf8")));
  }
  return { fontes, indice: new IndiceNormas(trechos), ausentes, ultimaTentativaLei: 0 };
}

const cache = globalThis as unknown as { __ettoNormas?: Base };

function base(): Base {
  cache.__ettoNormas ??= montarBase(lerFontes());
  return cache.__ettoNormas;
}

/**
 * Sem o arquivo da lei (npm run normas não rodou), tenta baixá-la uma vez
 * e guarda em memória; grava em disco se der (em serverless o disco é só leitura).
 */
async function garantirLei(b: Base): Promise<void> {
  const lei = b.fontes.find((f) => f.id === ID_LEI);
  if (!lei?.url || !b.ausentes.has(ID_LEI)) return;
  if (process.env.ETTO_NORMAS_OFFLINE === "1") return;
  if (Date.now() - b.ultimaTentativaLei < INTERVALO_RETENTATIVA_MS) return;
  b.ultimaTentativaLei = Date.now();
  try {
    const texto = await baixarLei(lei.url, AbortSignal.timeout(PRAZO_DOWNLOAD_MS));
    try {
      fs.writeFileSync(path.join(PASTA, lei.arquivo), texto);
    } catch {
      /* disco somente leitura: fica só em memória */
    }
    b.indice = new IndiceNormas([...b.indice.trechos, ...trechosDeDocumento(lei, texto)]);
    b.ausentes.delete(ID_LEI);
  } catch (e) {
    console.warn("[normas] não consegui baixar a Lei 14.133:", (e as Error).message);
  }
}

export interface RespostaNorma {
  trechos: Resultado[];
  fontesDisponiveis: { id: string; fonte: string; tipo: string }[];
  indisponiveis: string[];
}

export async function consultarNorma(
  consulta: string,
  opcoes: { fonteId?: string; k?: number; base?: Base } = {},
): Promise<RespostaNorma> {
  const b = opcoes.base ?? base();
  if (!opcoes.base) await garantirLei(b);
  return {
    trechos: b.indice.buscar(consulta, { k: opcoes.k ?? 6, fonteId: opcoes.fonteId }),
    fontesDisponiveis: b.fontes
      .filter((f) => !b.ausentes.has(f.id))
      .map((f) => ({ id: f.id, fonte: f.fonte, tipo: f.tipo })),
    indisponiveis: b.fontes.filter((f) => b.ausentes.has(f.id)).map((f) => f.fonte),
  };
}
