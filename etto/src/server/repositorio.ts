import type { DatabaseSync, SQLInputValue } from "node:sqlite";

import { classificarItem } from "../core/classificacao.ts";
import { parseSpec, type Categoria } from "../core/spec.ts";
import type { PrecoArmazenado, PrecoRegistro } from "./types.ts";

const COLUNAS = {
  id: "id",
  categoria: "categoria",
  descricao: "descricao",
  infoComplementar: "info_complementar",
  cpu: "cpu",
  cpuModelo: "cpu_modelo",
  geracao: "geracao",
  ramGb: "ram_gb",
  armazenamentoGb: "armazenamento_gb",
  armazenamentoTipo: "armazenamento_tipo",
  telaPol: "tela_pol",
  orgao: "orgao",
  unidadeOrgao: "unidade_orgao",
  uf: "uf",
  municipio: "municipio",
  fornecedor: "fornecedor",
  cnpjFornecedor: "cnpj_fornecedor",
  unidadeMedida: "unidade_medida",
  quantidade: "quantidade",
  valorEstimado: "valor_estimado",
  valorUnitario: "valor_unitario",
  dataResultado: "data_resultado",
  dataPublicacao: "data_publicacao",
  link: "link",
  apiResultado: "api_resultado",
  status: "status",
  motivoDescarte: "motivo_descarte",
  origem: "origem",
  coletadoEm: "coletado_em",
} as const satisfies Record<keyof PrecoArmazenado, string>;

type Campo = keyof typeof COLUNAS;
const CAMPOS = Object.keys(COLUNAS) as Campo[];

/** Normaliza a unidade de fornecimento: "UNIDADE (UN)", "Und", "UNITÁRIO", "un." → "UN". */
export function normalizarUnidade(u: string | null | undefined): string {
  const t = (u ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/\.$/, "");
  if (!t || /^UN[A-Z]*\b/.test(t) || /\bUNIDADES?\b|\(UN\)/.test(t)) return "UN";
  return t;
}

/**
 * Enriquecimento único para toda entrada (seed ou PNCP): spec e classificação
 * vêm do mesmo parser, então mudar a regra e reprocessar a base é só regravar.
 */
export function enriquecer(
  r: PrecoRegistro,
  origem: PrecoArmazenado["origem"],
  coletadoEm: string,
  motivoExtra = "",
): PrecoArmazenado {
  const spec = parseSpec(`${r.descricao} ${r.infoComplementar ?? ""}`);
  const cls = classificarItem(r.descricao, r.valorUnitario);
  const motivo = cls.motivo || motivoExtra;
  return {
    ...r,
    ...spec,
    // A categoria do nome do item manda (spec completa pode citar "notebook" num desktop).
    categoria: cls.categoria ?? spec.categoria,
    unidadeMedida: normalizarUnidade(r.unidadeMedida),
    status: motivo ? "descartado" : "valido",
    motivoDescarte: motivo || null,
    origem,
    coletadoEm,
  };
}

export function salvarPrecos(db: DatabaseSync, precos: readonly PrecoArmazenado[]): number {
  if (!precos.length) return 0;
  const cols = CAMPOS.map((c) => COLUNAS[c]);
  // Upsert: um resultado pode mudar (homologação revista); `origem` seed é sobrescrita por pncp.
  const st = db.prepare(
    `INSERT INTO precos (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})
     ON CONFLICT(id) DO UPDATE SET ${cols
       .filter((c) => c !== "id")
       .map((c) => `${c}=excluded.${c}`)
       .join(",")}`,
  );
  let novos = 0;
  const existe = db.prepare("SELECT 1 FROM precos WHERE id = ?");
  db.exec("BEGIN");
  try {
    for (const p of precos) {
      if (!existe.get(p.id)) novos++;
      st.run(...CAMPOS.map((c) => (p[c] ?? null) as SQLInputValue));
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return novos;
}

function deLinha(l: Record<string, unknown>): PrecoArmazenado {
  const out: Record<string, unknown> = {};
  for (const c of CAMPOS) out[c] = l[COLUNAS[c]] ?? null;
  return out as unknown as PrecoArmazenado;
}

/** Preços válidos de uma categoria com resultado entre `desde` e `ate` (inclusive). */
export function listarValidos(
  db: DatabaseSync,
  categoria: Categoria,
  desde: string,
  ate: string,
): PrecoArmazenado[] {
  return db
    .prepare(
      `SELECT * FROM precos WHERE categoria = ? AND status = 'valido'
       AND data_resultado >= ? AND data_resultado <= ? ORDER BY data_resultado DESC`,
    )
    .all(categoria, desde, ate)
    .map((l) => deLinha(l as Record<string, unknown>));
}

export function contarPrecos(db: DatabaseSync): number {
  return Number((db.prepare("SELECT COUNT(*) AS n FROM precos").get() as { n: number }).n);
}

export function compraProcessadaDesde(db: DatabaseSync, chave: string): string | null {
  const l = db
    .prepare("SELECT processado_em FROM compras_processadas WHERE chave = ?")
    .get(chave) as { processado_em: string } | undefined;
  return l?.processado_em ?? null;
}

export function marcarCompra(db: DatabaseSync, chave: string, quando: string, itens: number) {
  db.prepare(
    `INSERT INTO compras_processadas (chave, processado_em, itens_computador) VALUES (?, ?, ?)
     ON CONFLICT(chave) DO UPDATE SET processado_em = excluded.processado_em, itens_computador = excluded.itens_computador`,
  ).run(chave, quando, itens);
}

export interface RegistroColeta {
  gatilho: "sob_demanda" | "periodica";
  categoria: Categoria;
  iniciadaEm: string;
  terminadaEm: string;
  comprasVarridas: number;
  precosNovos: number;
  interrompida: boolean;
  erro?: string | null;
}

export function registrarColeta(db: DatabaseSync, c: RegistroColeta) {
  db.prepare(
    `INSERT INTO coletas (gatilho, categoria, iniciada_em, terminada_em, compras_varridas, precos_novos, interrompida, erro)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    c.gatilho,
    c.categoria,
    c.iniciadaEm,
    c.terminadaEm,
    c.comprasVarridas,
    c.precosNovos,
    c.interrompida ? 1 : 0,
    c.erro ?? null,
  );
}

/** Início da última coleta sem erro da categoria (qualquer gatilho). */
export function ultimaColeta(db: DatabaseSync, categoria: Categoria): string | null {
  const l = db
    .prepare("SELECT MAX(iniciada_em) AS em FROM coletas WHERE categoria = ? AND erro IS NULL")
    .get(categoria) as { em: string | null } | undefined;
  return l?.em ?? null;
}
